const { testUri } = require('./testEnv');
const assert = require('assert');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const PendingSignup = require('../models/PendingSignup');
const ResumeRepo = require('../models/ResumeRepo');
const Branch = require('../models/Branch');
const Commit = require('../models/Commit');
const Comment = require('../models/Comment');
const ShareLink = require('../models/ShareLink');

async function expectValidationError(doc, fieldHint) {
  try {
    await doc.validate();
  } catch (err) {
    assert.strictEqual(err.name, 'ValidationError', `Expected ValidationError for ${fieldHint}`);
    if (fieldHint) {
      assert.ok(
        err.errors[fieldHint],
        `Expected error on "${fieldHint}", got: ${Object.keys(err.errors).join(', ')}`
      );
    }
    return;
  }
  throw new Error(`Expected validation to fail for "${fieldHint}", but it passed`);
}

function hasIndex(schema, keySpec, matchOpts = {}) {
  const expectedKey = JSON.stringify(keySpec);
  return schema.indexes().some(([keys, opts]) => {
    if (JSON.stringify(keys) !== expectedKey) return false;
    return Object.entries(matchOpts).every(
      ([k, v]) => JSON.stringify(opts[k]) === JSON.stringify(v)
    );
  });
}

async function expectDuplicateKey(fn, label) {
  try {
    await fn();
  } catch (err) {
    assert.strictEqual(err.code, 11000, `Expected E11000 for ${label}, got: ${err.message}`);
    return;
  }
  throw new Error(`Expected E11000 duplicate key error for ${label}, but insert succeeded`);
}

async function runSchemaAndIndexChecks() {
  await assert.rejects(() => connectDB(''), /MONGO_URI is missing or invalid/);
  await assert.rejects(() => connectDB('http://invalid'), /MONGO_URI is missing or invalid/);
  console.log('PASS connectDB rejects missing/invalid URI');

  const fakeId = () => new mongoose.Types.ObjectId();

  const validUser = new User({ name: 'Rohan Sharma', email: 'ROHAN@NIT.EDU', passwordHash: 'hashed' });
  await validUser.validate();
  assert.strictEqual(validUser.email, 'rohan@nit.edu');
  assert.strictEqual(validUser.toJSON().passwordHash, undefined);
  assert.strictEqual(validUser.toJSON().__v, undefined);
  assert.strictEqual(validUser.googleId, undefined);
  await expectValidationError(new User({ name: 'No Email', email: 'bad-email' }), 'email');
  assert.ok(hasIndex(User.schema, { googleId: 1 }, { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } }));
  console.log('PASS User schema, transform, and partial unique googleId index');

  const pending = new PendingSignup({
    name: 'Test Signup',
    email: ' Test@Example.test ',
    passwordHash: 'hashed',
    otpHash: 'a'.repeat(64),
    resendAvailableAt: new Date(Date.now() + 60_000),
    expiresAt: new Date(Date.now() + 600_000),
  });
  await pending.validate();
  assert.strictEqual(pending.email, 'test@example.test');
  assert.strictEqual(pending.attempts, 0);
  assert.ok(hasIndex(PendingSignup.schema, { email: 1 }, { unique: true }));
  assert.ok(hasIndex(PendingSignup.schema, { expiresAt: 1 }, { expireAfterSeconds: 0 }));
  console.log('PASS pending signup normalizes email and declares unique and TTL indexes');

  const validRepo = new ResumeRepo({ ownerId: fakeId(), title: 'B.Tech CSE 2026 Resume' });
  await validRepo.validate();
  assert.strictEqual(validRepo.defaultBranchName, 'main');
  assert.ok(hasIndex(ResumeRepo.schema, { ownerId: 1, updatedAt: -1 }));
  console.log('PASS ResumeRepo schema and compound index');

  const validBranch = new Branch({ repoId: fakeId(), name: 'sde-backend', parentBranchName: 'main' });
  await validBranch.validate();
  await expectValidationError(new Branch({ repoId: fakeId(), name: 'invalid branch name!' }), 'name');
  assert.ok(hasIndex(Branch.schema, { repoId: 1, name: 1 }, { unique: true }));
  console.log('PASS Branch schema and unique (repoId, name) index');

  const rootCommit = new Commit({
    repoId: fakeId(),
    branchId: fakeId(),
    depth: 0,
    isSnapshot: true,
    snapshotContent: '# Rohan Sharma\nB.Tech CSE',
    message: 'initial resume commit',
    authorId: fakeId(),
    shortHash: 'a1b2c3d',
  });
  await rootCommit.validate();

  await expectValidationError(
    new Commit({
      repoId: fakeId(),
      branchId: fakeId(),
      parentId: fakeId(),
      depth: 0,
      isSnapshot: false,
      delta: [{ op: 'equal', count: 1 }],
      message: 'bad root',
      authorId: fakeId(),
      shortHash: 'a1b2c3d',
    }),
    'isSnapshot'
  );

  await expectValidationError(
    new Commit({
      repoId: fakeId(),
      branchId: fakeId(),
      parentId: fakeId(),
      depth: 1,
      isSnapshot: false,
      message: 'missing delta',
      authorId: fakeId(),
      shortHash: 'a1b2c3d',
    }),
    'delta'
  );

  await expectValidationError(
    new Commit({
      repoId: fakeId(),
      branchId: fakeId(),
      depth: 1,
      isSnapshot: true,
      snapshotContent: 'ok',
      message: 'bad hash',
      authorId: fakeId(),
      shortHash: 'UPPER!!',
    }),
    'shortHash'
  );

  const deltaCommit = new Commit({
    repoId: fakeId(),
    branchId: fakeId(),
    parentId: fakeId(),
    depth: 1,
    isSnapshot: false,
    delta: [{ op: 'equal', count: 2 }, { op: 'insert', lines: ['- Added Redis caching'] }],
    message: 'quantify caching metric',
    authorId: fakeId(),
    shortHash: '1234567',
  });
  await deltaCommit.validate();
  assert.ok(hasIndex(Commit.schema, { branchId: 1, depth: -1 }));
  console.log('PASS Commit snapshot/delta invariants and indexes');

  const validComment = new Comment({
    repoId: fakeId(),
    branchId: fakeId(),
    commitId: fakeId(),
    authorName: 'Aman (Senior)',
    lineNumber: 12,
    anchorText: '- Improved API performance',
    body: 'Quantify API latency drop instead of saying improved performance',
    suggestedText: '- Reduced REST API p95 latency from 420ms to 140ms using Redis caching',
  });
  await validComment.validate();
  assert.strictEqual(validComment.status, 'open');
  await expectValidationError(
    new Comment({
      repoId: fakeId(),
      branchId: fakeId(),
      commitId: fakeId(),
      authorName: 'Aman',
      lineNumber: 0,
      body: 'invalid line',
    }),
    'lineNumber'
  );
  await expectValidationError(
    new Comment({
      repoId: fakeId(),
      branchId: fakeId(),
      commitId: fakeId(),
      authorName: 'Aman',
      lineNumber: 3,
      body: 'bad status',
      status: 'closed',
    }),
    'status'
  );
  console.log('PASS Comment schema and indexes');

  const validShare = new ShareLink({
    token: crypto.randomBytes(24).toString('hex'),
    repoId: fakeId(),
    branchId: fakeId(),
    role: 'reviewer',
    expiresAt: new Date(Date.now() + 86400000),
    createdBy: fakeId(),
  });
  await validShare.validate();
  assert.strictEqual(validShare.isRevoked, false);
  await expectValidationError(
    new ShareLink({
      token: crypto.randomBytes(24).toString('hex'),
      repoId: fakeId(),
      branchId: fakeId(),
      role: 'admin',
      expiresAt: new Date(Date.now() + 86400000),
      createdBy: fakeId(),
    }),
    'role'
  );
  assert.ok(hasIndex(ShareLink.schema, { repoId: 1, isRevoked: 1, expiresAt: 1 }));
  console.log('PASS ShareLink schema and indexes');
}

async function runLiveMongoChecks(testUri) {
  await connectDB(testUri);
  await Promise.all([
    User.syncIndexes(),
    PendingSignup.syncIndexes(),
    ResumeRepo.syncIndexes(),
    Branch.syncIndexes(),
    Commit.syncIndexes(),
    Comment.syncIndexes(),
    ShareLink.syncIndexes(),
  ]);

  const tag = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const createdIds = { users: [], repos: [], branches: [], commits: [], comments: [], shares: [] };
  const pendingEmail = `pending_${tag}@branchcv.test`;

  try {
    const indexes = await PendingSignup.collection.indexes();
    assert.ok(indexes.some((i) => i.key.expiresAt === 1 && i.expireAfterSeconds === 0));
    assert.ok(indexes.some((i) => i.key.email === 1 && i.unique === true));
    const pending = {
      name: 'Pending User', email: pendingEmail, passwordHash: 'test-hash', otpHash: 'test-otp-hash',
      resendAvailableAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
    };
    await PendingSignup.create(pending);
    await expectDuplicateKey(() => PendingSignup.create({ ...pending, email: pendingEmail.toUpperCase() }),
      'duplicate PendingSignup.email');
    console.log('PASS MongoDB enforces unique pending email (E11000) and has a zero-second TTL index');

    const u1 = await User.create({ name: 'Test One', email: `u1_${tag}@branchcv.test`, passwordHash: 'x' });
    createdIds.users.push(u1._id);
    const u2 = await User.create({ name: 'Test Two', email: `u2_${tag}@branchcv.test`, passwordHash: 'y' });
    createdIds.users.push(u2._id);
    console.log('PASS multiple email-only users allowed without googleId collision');

    await expectDuplicateKey(
      () => User.create({ name: 'Dup Email', email: `u1_${tag}@branchcv.test`, passwordHash: 'z' }),
      'duplicate User.email'
    );

    const g1 = await User.create({ name: 'G One', email: `g1_${tag}@branchcv.test`, googleId: `gid_${tag}` });
    createdIds.users.push(g1._id);
    await expectDuplicateKey(
      () => User.create({ name: 'G Two', email: `g2_${tag}@branchcv.test`, googleId: `gid_${tag}` }),
      'duplicate User.googleId'
    );
    console.log('PASS duplicate User.email and User.googleId rejected with E11000');

    const repo = await ResumeRepo.create({ ownerId: u1._id, title: `Repo ${tag}` });
    createdIds.repos.push(repo._id);

    const b1 = await Branch.create({ repoId: repo._id, name: 'main' });
    createdIds.branches.push(b1._id);
    await expectDuplicateKey(
      () => Branch.create({ repoId: repo._id, name: 'main' }),
      'duplicate Branch (repoId, name)'
    );
    console.log('PASS duplicate Branch name in same repo rejected with E11000');

    const repo2 = await ResumeRepo.create({ ownerId: u1._id, title: `Repo2 ${tag}` });
    createdIds.repos.push(repo2._id);
    const b2 = await Branch.create({ repoId: repo2._id, name: 'main' });
    createdIds.branches.push(b2._id);
    console.log('PASS same Branch name allowed in a different repo');

    const commit = await Commit.create({
      repoId: repo._id,
      branchId: b1._id,
      depth: 0,
      isSnapshot: true,
      snapshotContent: '# Test Resume',
      message: 'init',
      authorId: u1._id,
      shortHash: 'abcdef0',
    });
    createdIds.commits.push(commit._id);

    const comment = await Comment.create({
      repoId: repo._id,
      branchId: b1._id,
      commitId: commit._id,
      authorName: 'Senior Reviewer',
      lineNumber: 1,
      anchorText: '# Test Resume',
      body: 'Add target role subtitle',
    });
    createdIds.comments.push(comment._id);

    const token = crypto.randomBytes(24).toString('hex');
    const share = await ShareLink.create({
      token,
      repoId: repo._id,
      branchId: b1._id,
      role: 'reviewer',
      expiresAt: new Date(Date.now() + 86400000),
      createdBy: u1._id,
    });
    createdIds.shares.push(share._id);
    await expectDuplicateKey(
      () =>
        ShareLink.create({
          token,
          repoId: repo._id,
          branchId: b1._id,
          role: 'view',
          expiresAt: new Date(Date.now() + 86400000),
          createdBy: u1._id,
        }),
      'duplicate ShareLink.token'
    );
    console.log('PASS Commit, Comment, and unique ShareLink.token verified on test MongoDB');
  } finally {
    await Promise.all([
      PendingSignup.deleteMany({ email: pendingEmail }),
      ShareLink.deleteMany({ _id: { $in: createdIds.shares } }),
      Comment.deleteMany({ _id: { $in: createdIds.comments } }),
      Commit.deleteMany({ _id: { $in: createdIds.commits } }),
      Branch.deleteMany({ _id: { $in: createdIds.branches } }),
      ResumeRepo.deleteMany({ _id: { $in: createdIds.repos } }),
      User.deleteMany({ _id: { $in: createdIds.users } }),
    ]);
    await disconnectDB();
    console.log('PASS test records cleaned up');
  }
}

async function main() {
  await runSchemaAndIndexChecks();

  if (!testUri) {
    console.log('SKIP MongoDB integration checks: TEST_MONGO_URI is unset.');
    return;
  }

  await runLiveMongoChecks(testUri);
}

main().catch((err) => {
  console.error('FAIL verifyDb:', err);
  process.exit(1);
});
