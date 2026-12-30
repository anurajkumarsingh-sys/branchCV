const { testUri } = require('./testEnv');

const assert = require('assert');
const crypto = require('crypto');
const { createCollectionStub } = require('./collectionStub');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const { signAuthToken } = require('../controllers/authController');
const ResumeRepo = require('../models/ResumeRepo');
const Branch = require('../models/Branch');
const Commit = require('../models/Commit');
const Comment = require('../models/Comment');
const ShareLink = require('../models/ShareLink');
const app = require('../index');

async function main() {
  const stubs = [];
  if (testUri) {
    console.log('[MODE: test MongoDB]');
    await connectDB(testUri);
    await Promise.all([
      User.syncIndexes(),
      ResumeRepo.syncIndexes(),
      Branch.syncIndexes(),
      Commit.syncIndexes(),
      Comment.syncIndexes(),
      ShareLink.syncIndexes(),
    ]);
  } else {
    console.log('[MODE: local in-memory Mongoose stubs — TEST_MONGO_URI unset]');
    stubs.push(createCollectionStub(User, [['email']]));
    stubs.push(createCollectionStub(ResumeRepo));
    stubs.push(createCollectionStub(Branch, [['repoId', 'name']]));
    stubs.push(createCollectionStub(Commit));
    stubs.push(createCollectionStub(Comment));
    stubs.push(createCollectionStub(ShareLink, [['token']]));
  }

  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const cleanup = { userIds: [], repoIds: [] };

  const req = async (route, { method = 'GET', body, token } = {}) => {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };

  try {
    const tag = `${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

    const noAuth = await req('/api/repos');
    assert.strictEqual(noAuth.status, 401);
    console.log('PASS /api/repos requires JWT (401)');

    const owner = await User.create({ name: 'Ananya Verma', email: `ananya.${tag}@nit.edu` });
    cleanup.userIds.push(owner._id);
    const other = await User.create({ name: 'Other User', email: `other.${tag}@nit.edu` });
    cleanup.userIds.push(other._id);
    const tokenA = signAuthToken(owner);
    const tokenB = signAuthToken(other);

    const created = await req('/api/repos', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Placements 2026 Resume', description: 'B.Tech CSE master resume' },
    });
    assert.strictEqual(created.status, 201);
    const repoId = created.body.repo._id;
    const mainBranchId = created.body.branch._id;
    let mainHeadId = created.body.initialCommit._id;
    let mainContent = created.body.content;
    cleanup.repoIds.push(repoId);

    assert.strictEqual(created.body.initialCommit.depth, 0);
    assert.strictEqual(created.body.initialCommit.isSnapshot, true);
    assert.strictEqual(created.body.branch.name, 'main');
    console.log('PASS POST /api/repos creates repo + main + root snapshot commit (depth 0)');

    const oversized = await req('/api/repos', {
      method: 'POST', token: tokenA,
      body: { title: 'Oversized', initialContent: 'x'.repeat(100 * 1024 + 1) },
    });
    assert.strictEqual(oversized.status, 413);
    const manyLines = await req(`/api/repos/${repoId}/branches/${mainBranchId}/commits`, {
      method: 'POST', token: tokenA,
      body: { message: 'Too many lines', content: 'x\n'.repeat(3000) },
    });
    assert.strictEqual(manyLines.status, 413);
    console.log('PASS oversized resumes and commits are rejected before writes');

    const list = await req('/api/repos', { token: tokenA });
    assert.strictEqual(list.status, 200);
    assert.strictEqual(list.body.repos.length, 1);
    assert.strictEqual(list.body.repos[0].branchCount, 1);
    assert.strictEqual(list.body.repos[0].latestCommit.depth, 0);
    console.log('PASS GET /api/repos returns enriched repo card summary');

    for (let i = 1; i <= 6; i++) {
      mainContent = `${mainContent}\n- Added milestone #${i}`;
      const res = await req(`/api/repos/${repoId}/branches/${mainBranchId}/commits`, {
        method: 'POST',
        token: tokenA,
        body: {
          content: mainContent,
          message: `main commit #${i}`,
          expectedHeadCommitId: mainHeadId,
        },
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.commit.depth, i);
      const expectedSnapshot = i === 5;
      assert.strictEqual(
        res.body.commit.isSnapshot,
        expectedSnapshot,
        `Expected commit #${i} isSnapshot=${expectedSnapshot}`
      );
      const stored = await Commit.findById(res.body.commit._id).lean();
      if (expectedSnapshot) {
        assert.strictEqual(typeof stored.snapshotContent, 'string');
        assert.strictEqual(stored.delta, null);
      } else {
        assert.strictEqual(stored.snapshotContent, null);
        assert.ok(Array.isArray(stored.delta));
      }
      mainHeadId = res.body.commit._id;
    }
    console.log('PASS 6 commits on main: depth 5 is snapshot, depths 1/2/3/4/6 are deltas');

    const stale = await req(`/api/repos/${repoId}/branches/${mainBranchId}/commits`, {
      method: 'POST',
      token: tokenA,
      body: {
        content: mainContent + '\n- stale',
        message: 'stale commit',
        expectedHeadCommitId: created.body.initialCommit._id,
      },
    });
    assert.strictEqual(stale.status, 409);
    assert.strictEqual(stale.body.currentHeadCommitId, mainHeadId);
    console.log('PASS optimistic concurrency rejects stale expectedHeadCommitId (409)');

    const historyRes = await req(`/api/repos/${repoId}/branches/${mainBranchId}/commits`, {
      token: tokenA,
    });
    assert.strictEqual(historyRes.status, 200);
    assert.strictEqual(historyRes.body.commits.length, 7);
    assert.strictEqual(historyRes.body.commits[0].depth, 6);
    assert.strictEqual(historyRes.body.commits[6].depth, 0);
    console.log('PASS branch commit history returns 7 commits newest-first');

    const forkRes = await req(`/api/repos/${repoId}/branches`, {
      method: 'POST',
      token: tokenA,
      body: { name: 'sde-backend', sourceBranchName: 'main' },
    });
    assert.strictEqual(forkRes.status, 201);
    const sdeBranchId = forkRes.body.branch._id;
    let sdeHeadId = forkRes.body.branch.headCommitId;
    assert.strictEqual(sdeHeadId, mainHeadId);
    assert.strictEqual(forkRes.body.branch.baseCommitId, mainHeadId);
    assert.strictEqual(forkRes.body.branch.parentBranchName, 'main');
    console.log('PASS O(1) branch creation sets headCommitId + baseCommitId + parentBranchName');

    const dupBranch = await req(`/api/repos/${repoId}/branches`, {
      method: 'POST',
      token: tokenA,
      body: { name: 'sde-backend' },
    });
    assert.strictEqual(dupBranch.status, 409);
    console.log('PASS duplicate branch name rejected (409)');

    const mainUpdatedContent = mainContent.replace('CGPA: 8.4/10', 'CGPA: 8.8/10');
    const mainEdit = await req(`/api/repos/${repoId}/branches/${mainBranchId}/commits`, {
      method: 'POST',
      token: tokenA,
      body: {
        content: mainUpdatedContent,
        message: 'update CGPA after 7th sem result',
        expectedHeadCommitId: mainHeadId,
      },
    });
    assert.strictEqual(mainEdit.status, 201);
    mainHeadId = mainEdit.body.commit._id;

    const sdeUpdatedContent = mainContent
      .replace(
        'Parsed 100k+ structured access log rows with indexed time-range filtering',
        'Parsed 100k+ structured access log rows; cut p95 query latency from 480ms to 95ms using B-Tree indexing'
      )
      .replace('Git, Docker, Linux', 'Git, Docker, Redis, Linux');
    const sdeEdit = await req(`/api/repos/${repoId}/branches/${sdeBranchId}/commits`, {
      method: 'POST',
      token: tokenA,
      body: {
        content: sdeUpdatedContent,
        message: 'quantify LogLens latency and add Redis',
        expectedHeadCommitId: sdeHeadId,
      },
    });
    assert.strictEqual(sdeEdit.status, 201);
    sdeHeadId = sdeEdit.body.commit._id;

    const sdeHistory = await req(`/api/repos/${repoId}/branches/${sdeBranchId}/commits`, {
      token: tokenA,
    });
    assert.strictEqual(sdeHistory.body.commits.length, 8);
    assert.strictEqual(sdeHistory.body.commits[1].depth, 6);
    console.log('PASS DAG history on child branch traverses ancestor commits from main');

    const cmpBranch = await req(`/api/repos/${repoId}/compare?from=main&to=sde-backend`, {
      token: tokenA,
    });
    assert.strictEqual(cmpBranch.status, 200);
    assert.strictEqual(cmpBranch.body.from.name, 'main');
    assert.strictEqual(cmpBranch.body.to.name, 'sde-backend');
    assert.ok(cmpBranch.body.stats.additions >= 2 && cmpBranch.body.stats.deletions >= 2);
    assert.ok(cmpBranch.body.diff.some((d) => Array.isArray(d.wordDiff) && d.wordDiff.length > 0));
    console.log('PASS GET /compare (branch vs branch) returns line + word diffs and stats');

    const cmpCommit = await req(
      `/api/repos/${repoId}/compare?from=${created.body.initialCommit._id}&to=${mainHeadId}`,
      { token: tokenA }
    );
    assert.strictEqual(cmpCommit.status, 200);
    assert.strictEqual(cmpCommit.body.from.type, 'commit');
    assert.ok(cmpCommit.body.stats.additions >= 7);
    console.log('PASS GET /compare (commit vs commit) works cleanly');

    const syncRes = await req(`/api/repos/${repoId}/branches/${sdeBranchId}/sync-parent`, {
      method: 'POST',
      token: tokenA,
      body: {},
    });
    assert.strictEqual(syncRes.status, 200);
    assert.strictEqual(syncRes.body.status, 'synced');
    assert.strictEqual(syncRes.body.commit.secondParentId, mainHeadId);
    assert.strictEqual(syncRes.body.branch.baseCommitId, mainHeadId);
    sdeHeadId = syncRes.body.commit._id;

    const getMerged = await req(`/api/commits/${sdeHeadId}`, { token: tokenA });
    assert.strictEqual(getMerged.status, 200);
    assert.ok(getMerged.body.content.includes('CGPA: 8.8/10'));
    assert.ok(getMerged.body.content.includes('480ms to 95ms'));
    assert.ok(getMerged.body.content.includes('Redis'));
    console.log('PASS clean 3-way sync merges main + sde-backend with secondParentId DAG pointer');

    const upToDate = await req(`/api/repos/${repoId}/branches/${sdeBranchId}/sync-parent`, {
      method: 'POST',
      token: tokenA,
      body: {},
    });
    assert.strictEqual(upToDate.status, 200);
    assert.strictEqual(upToDate.body.status, 'up-to-date');
    console.log('PASS second sync-parent returns up-to-date');

    const mainConflict = await req(`/api/repos/${repoId}/branches/${mainBranchId}/commits`, {
      method: 'POST',
      token: tokenA,
      body: {
        content: mainUpdatedContent.replace('CGPA: 8.8/10', 'CGPA: 8.9/10'),
        message: 'final CGPA correction',
        expectedHeadCommitId: mainHeadId,
      },
    });
    mainHeadId = mainConflict.body.commit._id;

    const sdeConflict = await req(`/api/repos/${repoId}/branches/${sdeBranchId}/commits`, {
      method: 'POST',
      token: tokenA,
      body: {
        content: getMerged.body.content.replace('CGPA: 8.8/10', 'CGPA: 8.85/10 (Expected)'),
        message: 'provisional CGPA edit',
        expectedHeadCommitId: sdeHeadId,
      },
    });
    sdeHeadId = sdeConflict.body.commit._id;

    const conflictSync = await req(`/api/repos/${repoId}/branches/${sdeBranchId}/sync-parent`, {
      method: 'POST',
      token: tokenA,
      body: {},
    });
    assert.strictEqual(conflictSync.status, 200);
    assert.strictEqual(conflictSync.body.status, 'conflict');
    assert.ok(conflictSync.body.mergedContent.includes('<<<<<<< current'));
    assert.ok(conflictSync.body.mergedContent.includes('>>>>>>> incoming'));
    const branchAfterConflict = await Branch.findById(sdeBranchId).lean();
    assert.strictEqual(branchAfterConflict.headCommitId.toString(), sdeHeadId);
    console.log('PASS conflicting sync-parent returns markers without mutating branch head');

    const resolvedContent = getMerged.body.content.replace('CGPA: 8.8/10', 'CGPA: 8.9/10');
    const wrongParent = await req(`/api/repos/${repoId}/branches/${sdeBranchId}/commits`, {
      method: 'POST', token: tokenA,
      body: { content: resolvedContent, message: 'Invalid merge', secondParentId: sdeHeadId },
    });
    assert.strictEqual(wrongParent.status, 409);
    console.log('PASS merge rejects a same-repo commit that is not the parent head');

    const resolvedCommit = await req(`/api/repos/${repoId}/branches/${sdeBranchId}/commits`, {
      method: 'POST',
      token: tokenA,
      body: {
        content: resolvedContent,
        message: 'resolve CGPA conflict from main',
        expectedHeadCommitId: sdeHeadId,
        secondParentId: mainHeadId,
      },
    });
    assert.strictEqual(resolvedCommit.status, 201);
    assert.strictEqual(resolvedCommit.body.branch.baseCommitId, mainHeadId);
    console.log('PASS committing resolved conflict advances baseCommitId and records secondParentId');

    const repoPath = `/api/repos/${repoId}`;
    const childPath = `${repoPath}/branches/${sdeBranchId}`;
    for (const [method, route] of [
      ['GET', repoPath],
      ['GET', `/api/commits/${mainHeadId}`],
      ['GET', `${childPath}/commits`],
      ['GET', `${repoPath}/compare?from=main&to=sde-backend`],
      ['POST', `${childPath}/sync-parent`],
      ['DELETE', repoPath],
    ]) {
      const forbidden = await req(route, { method, token: tokenB, body: method === 'POST' ? {} : undefined });
      assert.strictEqual(forbidden.status, 403, `${method} ${route}`);
      assert.ok(!('content' in forbidden.body));
    }
    console.log('PASS non-owner cannot read repo or commits, compare, sync or delete the repo');

    const write = (label) => req(`${repoPath}/branches/${mainBranchId}/commits`, {
      method: 'POST', token: tokenA,
      body: { expectedHeadCommitId: mainHeadId, message: label, content: `# ${label}` },
    });
    const writes = await Promise.all([write('First update'), write('Second update')]);
    const [winner, loser] = writes.sort((a, b) => a.status - b.status);
    assert.strictEqual(winner.status, 201);
    assert.strictEqual(loser.status, 409);
    const winnerId = winner.body.commit._id;
    assert.strictEqual(loser.body.currentHeadCommitId, winnerId);
    assert.strictEqual(String((await Branch.findById(mainBranchId)).headCommitId), winnerId);
    const children = await Commit.find({ branchId: mainBranchId, parentId: mainHeadId }).lean();
    assert.deepStrictEqual(children.map((c) => String(c._id)), [winnerId]);
    console.log('PASS concurrent commits from one head leave one winner and no orphan');

    const del = await req(`/api/repos/${repoId}`, { method: 'DELETE', token: tokenA });
    assert.strictEqual(del.status, 200);
    assert.strictEqual(del.body.deleted, true);
    const remainingBranches = await Branch.find({ repoId }).lean();
    const remainingCommits = await Commit.find({ repoId }).lean();
    assert.strictEqual(remainingBranches.length, 0);
    assert.strictEqual(remainingCommits.length, 0);
    cleanup.repoIds = [];
    console.log('PASS DELETE /api/repos/:repoId cascade-cleans branches and commits');
  } finally {
    server.close();
    if (testUri) {
      if (cleanup.repoIds.length) {
        await Promise.all([
          ShareLink.deleteMany({ repoId: { $in: cleanup.repoIds } }),
          Comment.deleteMany({ repoId: { $in: cleanup.repoIds } }),
          Commit.deleteMany({ repoId: { $in: cleanup.repoIds } }),
          Branch.deleteMany({ repoId: { $in: cleanup.repoIds } }),
          ResumeRepo.deleteMany({ _id: { $in: cleanup.repoIds } }),
        ]);
      }
      if (cleanup.userIds.length) {
        await User.deleteMany({ _id: { $in: cleanup.userIds } });
      }
      await disconnectDB();
      console.log('PASS MongoDB integration test data cleaned up');
    } else {
      stubs.forEach((s) => s.restore());
    }
  }
}

main().catch((err) => {
  console.error('FAIL verifyRepos:', err);
  process.exit(1);
});
