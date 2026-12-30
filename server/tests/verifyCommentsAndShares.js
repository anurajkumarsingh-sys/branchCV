process.env.NODE_ENV = 'test';

const assert = require('assert');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const ResumeRepo = require('../models/ResumeRepo');
const Branch = require('../models/Branch');
const Commit = require('../models/Commit');
const Comment = require('../models/Comment');
const ShareLink = require('../models/ShareLink');
const app = require('../index');

function createCollectionStub(Model, uniqueKeys = []) {
  const store = new Map();
  const originals = {
    create: Model.create,
    find: Model.find,
    findOne: Model.findOne,
    findById: Model.findById,
    findOneAndUpdate: Model.findOneAndUpdate,
    updateOne: Model.updateOne,
    deleteOne: Model.deleteOne,
    deleteMany: Model.deleteMany,
  };

  function matches(doc, filter = {}) {
    return Object.entries(filter).every(([key, cond]) => {
      const val = doc[key];
      if (cond && typeof cond === 'object' && !(cond instanceof mongoose.Types.ObjectId) && !(cond instanceof Date)) {
        if ('$in' in cond) return cond.$in.some((item) => String(item) === String(val));
      }
      if (cond === null) return val === null || val === undefined;
      if (val === null || val === undefined) return false;
      return String(val) === String(cond);
    });
  }

  function applySelect(obj, selectStr) {
    if (!selectStr) return obj;
    const copy = { ...obj };
    const tokens = selectStr.trim().split(/\s+/);
    if (tokens.every((t) => t.startsWith('-'))) {
      for (const t of tokens) delete copy[t.slice(1)];
      return copy;
    }
    const picked = { _id: obj._id };
    for (const t of tokens) {
      const field = t.startsWith('+') ? t.slice(1) : t;
      if (field in obj) picked[field] = obj[field];
    }
    return picked;
  }

  function wrapDoc(raw, selectStr = null) {
    const projected = applySelect(raw, selectStr);
    return {
      ...projected,
      async save() {
        const stored = store.get(String(this._id));
        if (stored) {
          for (const [k, v] of Object.entries(this)) {
            if (typeof v !== 'function' && k !== 'save' && k !== 'toJSON') {
              stored[k] = v;
            }
          }
        }
        return this;
      },
      toJSON() {
        const out = {};
        for (const [k, v] of Object.entries(this)) {
          if (typeof v !== 'function' && k !== 'passwordHash' && k !== '__v') {
            out[k] = v;
          }
        }
        return out;
      },
    };
  }

  function makeQuery(execFn, isArray = false) {
    let selectStr = null;
    let sortSpec = null;
    const q = {
      select(s) {
        selectStr = s;
        return q;
      },
      sort(s) {
        sortSpec = s;
        return q;
      },
      lean() {
        return q;
      },
      then(resolve, reject) {
        try {
          let result = execFn();
          if (isArray) {
            if (sortSpec) {
              const [[field, dir]] = Object.entries(sortSpec);
              result = [...result].sort((a, b) => {
                const av = a[field] instanceof Date ? a[field].getTime() : a[field];
                const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
                return dir < 0 ? (bv > av ? 1 : bv < av ? -1 : 0) : (av > bv ? 1 : av < bv ? -1 : 0);
              });
            }
            return Promise.resolve(result.map((r) => wrapDoc(r, selectStr))).then(resolve, reject);
          }
          if (!result) return Promise.resolve(null).then(resolve, reject);
          return Promise.resolve(wrapDoc(result, selectStr)).then(resolve, reject);
        } catch (err) {
          return Promise.reject(err).then(resolve, reject);
        }
      },
    };
    return q;
  }

  Model.create = async (data) => {
    for (const keyFields of uniqueKeys) {
      for (const existing of store.values()) {
        if (keyFields.every((f) => data[f] !== undefined && String(existing[f]) === String(data[f]))) {
          const err = new Error(`E11000 duplicate key on ${keyFields.join(',')}`);
          err.code = 11000;
          throw err;
        }
      }
    }
    const now = new Date();
    const raw = { _id: new mongoose.Types.ObjectId(), createdAt: now, updatedAt: now, ...data };
    if (Model.modelName === 'ResumeRepo') raw.defaultBranchName = raw.defaultBranchName || 'main';
    if (Model.modelName === 'Branch') {
      raw.headCommitId = raw.headCommitId ?? null;
      raw.parentBranchName = raw.parentBranchName ?? null;
      raw.baseCommitId = raw.baseCommitId ?? null;
    }
    if (Model.modelName === 'Comment') {
      raw.status = raw.status || 'open';
      raw.authorId = raw.authorId ?? null;
      raw.suggestedText = raw.suggestedText ?? null;
    }
    if (Model.modelName === 'ShareLink') {
      raw.isRevoked = raw.isRevoked ?? false;
    }
    store.set(String(raw._id), raw);
    return wrapDoc(raw);
  };

  Model.find = (filter) => makeQuery(() => Array.from(store.values()).filter((d) => matches(d, filter)), true);
  Model.findOne = (filter) => makeQuery(() => Array.from(store.values()).find((d) => matches(d, filter)) || null);
  Model.findById = (id) => makeQuery(() => store.get(String(id)) || null);

  Model.findOneAndUpdate = async (filter, update) => {
    const found = Array.from(store.values()).find((d) => matches(d, filter));
    if (!found) return null;
    if (update.$set) Object.assign(found, update.$set);
    found.updatedAt = new Date();
    return wrapDoc(found);
  };

  Model.updateOne = async (filter, update) => {
    const found = Array.from(store.values()).find((d) => matches(d, filter));
    if (!found) return { modifiedCount: 0 };
    if (update.$set) Object.assign(found, update.$set);
    return { modifiedCount: 1 };
  };

  Model.deleteOne = async (filter) => {
    const found = Array.from(store.values()).find((d) => matches(d, filter));
    if (!found) return { deletedCount: 0 };
    store.delete(String(found._id));
    return { deletedCount: 1 };
  };

  Model.deleteMany = async (filter) => {
    let count = 0;
    for (const [id, d] of store.entries()) {
      if (matches(d, filter)) {
        store.delete(id);
        count++;
      }
    }
    return { deletedCount: count };
  };

  return { store, restore: () => Object.assign(Model, originals) };
}

async function main() {
  const testUri = process.env.TEST_MONGO_URI?.trim();

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  }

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

  const req = async (route, { method = 'GET', body, token, shareToken } = {}) => {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    if (shareToken) headers['X-Share-Token'] = shareToken;
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };

  try {
    const tag = `${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

    const owner = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Ananya Verma', email: `ananya.${tag}@nit.edu`, password: 'Password@123' },
    });
    const tokenOwner = owner.body.token;
    cleanup.userIds.push(owner.body.user._id);

    const stranger = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Stranger', email: `stranger.${tag}@nit.edu`, password: 'Password@123' },
    });
    const tokenStranger = stranger.body.token;
    cleanup.userIds.push(stranger.body.user._id);

    const repoRes = await req('/api/repos', {
      method: 'POST',
      token: tokenOwner,
      body: { title: 'Backend Placement Resume' },
    });
    const repoId = repoRes.body.repo._id;
    const mainBranchId = repoRes.body.branch._id;
    let mainHeadId = repoRes.body.initialCommit._id;
    const starterContent = repoRes.body.content;
    cleanup.repoIds.push(repoId);

    const altBranch = await req(`/api/repos/${repoId}/branches`, {
      method: 'POST',
      token: tokenOwner,
      body: { name: 'analyst-role', sourceBranchName: 'main' },
    });
    const altBranchId = altBranch.body.branch._id;

    const viewShare = await req(`/api/repos/${repoId}/share`, {
      method: 'POST',
      token: tokenOwner,
      body: { branchId: mainBranchId, role: 'view', duration: '24h' },
    });
    assert.strictEqual(viewShare.status, 201);
    const viewToken = viewShare.body.shareLink.token;

    const reviewerShare = await req(`/api/repos/${repoId}/share`, {
      method: 'POST',
      token: tokenOwner,
      body: { branchId: mainBranchId, role: 'reviewer', duration: '7d' },
    });
    assert.strictEqual(reviewerShare.status, 201);
    const reviewerToken = reviewerShare.body.shareLink.token;
    const reviewerShareId = reviewerShare.body.shareLink._id;
    console.log('PASS created view (24h) and reviewer (7d) share links');

    const sharesList = await req(`/api/repos/${repoId}/shares`, { token: tokenOwner });
    assert.strictEqual(sharesList.status, 200);
    assert.strictEqual(sharesList.body.shares.length, 2);
    assert.ok(sharesList.body.shares.every((s) => s.branchName === 'main' && s.isExpired === false));
    console.log('PASS GET /api/repos/:repoId/shares lists active links with branchName');

    const badShare = await req('/api/share/nonexistent_token');
    assert.strictEqual(badShare.status, 404);
    console.log('PASS GET /api/share/:token rejects invalid token (404)');

    const publicView = await req(`/api/share/${viewToken}`);
    assert.strictEqual(publicView.status, 200);
    assert.strictEqual(publicView.body.role, 'view');
    assert.strictEqual(publicView.body.permissions.canComment, false);
    assert.strictEqual(publicView.body.content, starterContent);
    assert.deepStrictEqual(Object.keys(publicView.body.commit).sort(), ['_id', 'createdAt', 'shortHash']);
    assert.ok(!('ownerId' in publicView.body.repo));
    console.log('PASS GET /api/share/:token returns view-only payload');

    const viewCommentAttempt = await req(`/api/repos/${repoId}/branches/${mainBranchId}/comments`, {
      method: 'POST',
      shareToken: viewToken,
      body: { lineNumber: 10, body: 'Trying to comment with view link', authorName: 'Sneaky Viewer' },
    });
    assert.strictEqual(viewCommentAttempt.status, 403);
    console.log('PASS view-only share token gets 403 when attempting to comment');

    const wrongBranchAttempt = await req(`/api/repos/${repoId}/branches/${altBranchId}/comments`, {
      method: 'POST',
      shareToken: reviewerToken,
      body: { lineNumber: 10, body: 'Wrong branch', authorName: 'Senior Aman' },
    });
    assert.strictEqual(wrongBranchAttempt.status, 403);
    console.log('PASS reviewer token scoped to main cannot comment on analyst-role (403)');

    const altPath = `/api/repos/${repoId}/branches/${altBranchId}`;
    const mainComments = `/api/repos/${repoId}/branches/${mainBranchId}/comments`;
    const empty = await req(`${altPath}/commits`, {
      method: 'POST', token: tokenOwner, body: { content: '', message: 'Empty draft' },
    });
    assert.strictEqual(empty.status, 201);
    const feedback = { lineNumber: 1, authorName: 'Reviewer', body: 'Check heading' };
    const noLine = await req(`${altPath}/comments`, { method: 'POST', token: tokenOwner, body: feedback });
    assert.strictEqual(noLine.status, 400);
    const inherited = await req(`${altPath}/comments`, {
      method: 'POST', token: tokenOwner, body: { ...feedback, commitId: mainHeadId },
    });
    assert.strictEqual(inherited.status, 201);
    console.log('PASS empty head rejects comments but inherited fork history supports them');

    const foreign = { ...feedback, commitId: empty.body.commit._id };
    const guestWrongCommit = await req(mainComments, {
      method: 'POST', shareToken: reviewerToken, body: foreign,
    });
    assert.strictEqual(guestWrongCommit.status, 403);
    const ownerWrongCommit = await req(mainComments, { method: 'POST', token: tokenOwner, body: foreign });
    assert.strictEqual(ownerWrongCommit.status, 404);
    const wrongHistory = await req(`${mainComments}?commitId=${foreign.commitId}`, { token: tokenOwner });
    assert.strictEqual(wrongHistory.status, 404);
    console.log('PASS comment reads and writes reject unrelated commits in the same repo');

    const missingName = await req(`/api/repos/${repoId}/branches/${mainBranchId}/comments`, {
      method: 'POST',
      shareToken: reviewerToken,
      body: { lineNumber: 10, body: 'No name given' },
    });
    assert.strictEqual(missingName.status, 400);
    console.log('PASS guest reviewer comment requires authorName (400)');

    const lines = starterContent.split('\n');
    const targetIdx = lines.findIndex((l) => l.includes('Built REST endpoints in Node.js'));
    assert.ok(targetIdx > 0);
    const targetLineNum = targetIdx + 1;
    const suggestedLine = '  - Built Node.js + PostgreSQL settlement APIs serving 1.2k daily merchant payouts';

    const reviewerComment = await req(`/api/repos/${repoId}/branches/${mainBranchId}/comments`, {
      method: 'POST',
      shareToken: reviewerToken,
      body: {
        lineNumber: targetLineNum,
        commitId: mainHeadId,
        body: 'Quantify payout throughput instead of a generic REST bullet',
        suggestedText: suggestedLine,
        authorName: 'Aman (SDE-2, Senior)',
      },
    });
    assert.strictEqual(reviewerComment.status, 201);
    const commentId = reviewerComment.body.comment._id;
    assert.strictEqual(reviewerComment.body.comment.authorId, null);
    assert.strictEqual(reviewerComment.body.comment.anchorText, lines[targetIdx]);
    console.log(`PASS reviewer posted inline comment on line ${targetLineNum} with suggestion (201)`);

    const shiftedContent = [
      '# Ananya Verma',
      'Target Role: Software Development Engineer (Backend)',
      'Location: Prayagraj / Open to Relocate',
      'Portfolio: ananyav.dev',
      ...lines.slice(1),
    ].join('\n');

    const shiftCommit = await req(`/api/repos/${repoId}/branches/${mainBranchId}/commits`, {
      method: 'POST',
      token: tokenOwner,
      body: {
        content: shiftedContent,
        message: 'add target role and portfolio header lines',
        expectedHeadCommitId: mainHeadId,
      },
    });
    assert.strictEqual(shiftCommit.status, 201);
    const staleReview = await req(mainComments, {
      method: 'POST', shareToken: reviewerToken, body: { ...feedback, commitId: mainHeadId },
    });
    assert.strictEqual(staleReview.status, 403);
    console.log('PASS a reviewer cannot submit against a previous shared head');
    mainHeadId = shiftCommit.body.commit._id;

    const remappedList = await req(`/api/repos/${repoId}/branches/${mainBranchId}/comments`, {
      token: tokenOwner,
    });
    assert.strictEqual(remappedList.status, 200);
    const remapped = remappedList.body.comments[0];
    assert.strictEqual(remapped.originalLineNumber, targetLineNum);
    assert.strictEqual(remapped.lineNumber, targetLineNum + 3);
    assert.strictEqual(remapped.isOutdated, false);
    console.log(`PASS comment automatically remapped from line ${targetLineNum} -> ${remapped.lineNumber} after inserting 3 lines above`);

    const sharedAfterShift = await req(`/api/share/${reviewerToken}`);
    assert.strictEqual(sharedAfterShift.status, 200);
    assert.strictEqual(sharedAfterShift.body.permissions.canComment, true);
    assert.strictEqual(sharedAfterShift.body.comments[0].lineNumber, targetLineNum + 3);
    for (const field of ['authorId', 'repoId', 'branchId', 'commitId', '__v']) {
      assert.ok(!(field in sharedAfterShift.body.comments[0]));
    }
    console.log('PASS GET /api/share/:reviewerToken returns remapped comments');

    const resolved = await req(`/api/comments/${commentId}/resolve`, {
      method: 'PATCH',
      token: tokenOwner,
    });
    assert.strictEqual(resolved.status, 200);
    assert.strictEqual(resolved.body.comment.status, 'resolved');

    const reopened = await req(`/api/comments/${commentId}/resolve`, {
      method: 'PATCH',
      token: tokenOwner,
    });
    assert.strictEqual(reopened.status, 200);
    assert.strictEqual(reopened.body.comment.status, 'open');
    console.log('PASS PATCH /api/comments/:id/resolve toggles open <-> resolved');

    const accepted = await req(`/api/comments/${commentId}/accept-suggestion`, {
      method: 'POST',
      token: tokenOwner,
    });
    assert.strictEqual(accepted.status, 200);
    assert.strictEqual(accepted.body.appliedLineNumber, targetLineNum + 3);
    assert.strictEqual(accepted.body.comment.status, 'resolved');
    assert.strictEqual(accepted.body.commit.depth, 2);
    mainHeadId = accepted.body.commit._id;

    const newCommitFetch = await req(`/api/commits/${mainHeadId}`, { token: tokenOwner });
    const updatedLines = newCommitFetch.body.content.split('\n');
    assert.strictEqual(updatedLines[targetLineNum + 2], suggestedLine);
    assert.strictEqual(updatedLines[1], 'Target Role: Software Development Engineer (Backend)');
    console.log('PASS 1-click accept-suggestion applied to remapped line and created commit');

    const deadLineIdx = updatedLines.findIndex((l) => l.includes('Smart India Hackathon'));
    const doomedComment = await req(`/api/repos/${repoId}/branches/${mainBranchId}/comments`, {
      method: 'POST',
      token: tokenOwner,
      body: {
        lineNumber: deadLineIdx + 1,
        body: 'Expand this achievement',
        suggestedText: '- National Finalist, Smart India Hackathon 2024',
      },
    });
    const prunedContent = updatedLines.filter((_, idx) => idx !== deadLineIdx).join('\n');
    const pruneCommit = await req(`/api/repos/${repoId}/branches/${mainBranchId}/commits`, {
      method: 'POST',
      token: tokenOwner,
      body: {
        content: prunedContent,
        message: 'remove line to test outdated suggestion guard',
        expectedHeadCommitId: mainHeadId,
      },
    });
    assert.strictEqual(pruneCommit.status, 201);
    const staleAccept = await req(
      `/api/comments/${doomedComment.body.comment._id}/accept-suggestion`,
      { method: 'POST', token: tokenOwner }
    );
    assert.strictEqual(staleAccept.status, 409);
    console.log('PASS accept-suggestion rejects outdated/deleted anchored line (409)');

    const strangerShare = await req(`/api/repos/${repoId}/shares`, { token: tokenStranger });
    assert.strictEqual(strangerShare.status, 403);
    const strangerResolve = await req(`/api/comments/${commentId}/resolve`, {
      method: 'PATCH',
      token: tokenStranger,
    });
    assert.strictEqual(strangerResolve.status, 403);
    console.log('PASS non-owner gets 403 on share management and comment actions');

    const revokeRes = await req(`/api/shares/${reviewerShareId}`, {
      method: 'DELETE',
      token: tokenOwner,
    });
    assert.strictEqual(revokeRes.status, 200);
    assert.strictEqual(revokeRes.body.revoked, true);

    const revokedGet = await req(`/api/share/${reviewerToken}`);
    assert.strictEqual(revokedGet.status, 410);
    const revokedPost = await req(`/api/repos/${repoId}/branches/${mainBranchId}/comments`, {
      method: 'POST',
      shareToken: reviewerToken,
      body: { lineNumber: 1, body: 'Should fail', authorName: 'Old Reviewer' },
    });
    assert.strictEqual(revokedPost.status, 410);
    console.log('PASS revoked share link returns 410 for both GET and POST comment');

    const expiredShare = await ShareLink.create({
      token: crypto.randomBytes(24).toString('hex'),
      repoId,
      branchId: mainBranchId,
      role: 'reviewer',
      expiresAt: new Date(Date.now() - 60_000),
      isRevoked: false,
      createdBy: owner.body.user._id,
    });
    const expiredGet = await req(`/api/share/${expiredShare.token}`);
    assert.strictEqual(expiredGet.status, 410);
    const expiredPost = await req(mainComments, {
      method: 'POST', shareToken: expiredShare.token, body: feedback,
    });
    assert.strictEqual(expiredPost.status, 410);
    console.log('PASS expired share link returns 410');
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
  console.error('FAIL verifyCommentsAndShares:', err);
  process.exit(1);
});
