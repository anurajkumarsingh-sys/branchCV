const { testUri } = require('./testEnv');

const assert = require('assert');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const PendingSignup = require('../models/PendingSignup');
const { sendSignupOtp } = require('../services/emailService');
const { googleAuth, register, verifySignupOtp } = require('../controllers/authController');
const app = require('../index');

// Keep extra controller cases independent of the HTTP suite's per-IP limit.
function callController(handler, body) {
  const res = { status: (status) => ({ json: (body) => ({ status, body }) }) };
  return handler({ body }, res, (err) => { throw err; });
}

function installInMemoryUserStore() {
  const docs = new Map();
  const originals = {
    findOne: User.findOne,
    findById: User.findById,
    create: User.create,
  };

  function wrapDoc(raw) {
    const doc = {
      _id: raw._id,
      name: raw.name,
      email: raw.email,
      passwordHash: raw.passwordHash,
      googleId: raw.googleId,
      avatar: raw.avatar || '',
      async save() {
        const stored = docs.get(this._id.toString());
        if (stored) {
          stored.googleId = this.googleId;
          stored.avatar = this.avatar;
          stored.name = this.name;
        }
        return this;
      },
      toJSON() {
        return {
          _id: this._id,
          name: this.name,
          email: this.email,
          googleId: this.googleId,
          avatar: this.avatar,
        };
      },
    };
    return doc;
  }

  function makeQuery(matchFn) {
    let includePassword = false;
    const query = {
      select(fields) {
        if (typeof fields === 'string' && fields.includes('+passwordHash')) {
          includePassword = true;
        }
        return query;
      },
      then(resolve, reject) {
        const found = Array.from(docs.values()).find(matchFn);
        if (!found) return Promise.resolve(null).then(resolve, reject);
        const copy = { ...found };
        if (!includePassword) copy.passwordHash = undefined;
        return Promise.resolve(wrapDoc(copy)).then(resolve, reject);
      },
    };
    return query;
  }

  User.findOne = (filter) =>
    makeQuery((d) => {
      if (filter.email !== undefined && d.email !== filter.email) return false;
      if (filter.googleId !== undefined && d.googleId !== filter.googleId) return false;
      return true;
    });

  User.findById = (id) =>
    makeQuery((d) => d._id.toString() === String(id));

  User.create = async (data) => {
    const email = data.email.toLowerCase();
    for (const existing of docs.values()) {
      if (existing.email === email) {
        const err = new Error('Duplicate email');
        err.code = 11000;
        throw err;
      }
      if (data.googleId && existing.googleId === data.googleId) {
        const err = new Error('Duplicate googleId');
        err.code = 11000;
        throw err;
      }
    }
    const raw = {
      _id: new mongoose.Types.ObjectId(),
      name: data.name,
      email,
      passwordHash: data.passwordHash ?? null,
      googleId: data.googleId,
      avatar: data.avatar || '',
    };
    docs.set(raw._id.toString(), raw);
    return wrapDoc(raw);
  };

  return () => {
    User.findOne = originals.findOne;
    User.findById = originals.findById;
    User.create = originals.create;
  };
}

// Stub only collection I/O so Mongoose still casts the filters and validates writes.
function installPendingStore() {
  const collection = PendingSignup.collection;
  let record = null;

  function matches(filter) {
    if (!record) return false;
    return Object.entries(filter).every(([key, value]) => {
      if (value.$lte !== undefined) return record[key] <= value.$lte;
      if (value.$gt !== undefined) return record[key] > value.$gt;
      if (value.$lt !== undefined) return record[key] < value.$lt;
      return String(record[key]) === String(value);
    });
  }

  collection.findOne = async (filter) => matches(filter) ? { ...record } : null;
  collection.findOneAndUpdate = async (filter, update, options) => {
    if (!matches(filter)) {
      if (!options.upsert) return null;
      if (record) throw Object.assign(new Error('Duplicate email'), { code: 11000 });
      record = { _id: new mongoose.Types.ObjectId(), email: filter.email };
    }
    Object.assign(record, update.$set);
    if (update.$inc) record.attempts += update.$inc.attempts;
    return { ...record };
  };
  collection.updateOne = async (filter, update) => {
    if (matches(filter)) Object.assign(record, update.$set);
    return { acknowledged: true };
  };
  collection.findOneAndDelete = async (filter) => {
    if (!matches(filter)) return null;
    const deleted = record;
    record = null;
    return deleted;
  };
  collection.deleteOne = collection.findOneAndDelete;
}

async function runTests(baseUrl, createdEmails, outbox) {
  const tag = `${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  const email = `rohan.${tag}@nit.edu`;
  const password = 'StrongPassword@123';
  createdEmails.push(email);

  const req = async (route, { method = 'GET', body, token } = {}) => {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return { status: res.status, body: json };
  };

  const badReg = await req('/api/auth/register', {
    method: 'POST',
    body: { name: 'R', email: 'not-an-email', password: '123' },
  });
  assert.strictEqual(badReg.status, 400);
  assert.ok(Array.isArray(badReg.body.details) && badReg.body.details.length >= 2);
  console.log('PASS POST /api/auth/register rejects invalid payload (400)');

  const missingReg = await req('/api/auth/register', { method: 'POST', body: {} });
  assert.strictEqual(missingReg.status, 400);
  assert.strictEqual(missingReg.body.error, 'Name is required');
  console.log('PASS POST /api/auth/register rejects missing fields with clean Zod v4 message (400)');

  const { registerSchema, verifySignupSchema } = require('../controllers/authController');
  const account = { name: 'Rohan Sharma', email };
  const boundary = '\u00e9'.repeat(36);
  assert.ok(registerSchema.safeParse({ ...account, password: boundary }).success);
  assert.ok(!registerSchema.safeParse({ ...account, password: boundary + 'a' }).success);
  console.log('PASS registration enforces 72 UTF-8 bytes, including multibyte passwords');

  for (const otp of ['12345', '1234567', 'abcdef', 123456]) {
    assert.ok(!verifySignupSchema.safeParse({ email, otp }).success);
  }
  console.log('PASS verification requires exactly six digits as a string');

  const signup = () => req('/api/auth/register', {
    method: 'POST', body: { name: account.name, email: email.toUpperCase(), password },
  });
  const verify = (otp) => req('/api/auth/verify-signup-otp', { method: 'POST', body: { email, otp } });
  const resend = () => req('/api/auth/resend-signup-otp', { method: 'POST', body: { email } });
  const pending = () => PendingSignup.findOne({ email });

  const reg = await signup();
  assert.strictEqual(reg.status, 202);
  assert.deepStrictEqual(reg.body, {
    requiresOtp: true, email, expiresInSeconds: 600, resendCooldownSeconds: 60,
  });
  assert.ok(!(await User.findOne({ email })));
  const first = await pending();
  assert.strictEqual(first.attempts, 0);
  assert.ok(first.passwordHash.startsWith('$2'));
  assert.ok(/^[a-f0-9]{64}$/.test(first.otpHash));
  assert.ok(outbox.length === 1 && outbox[0].email === email);
  assert.ok(/^\d{6}$/.test(outbox[0].otp));
  console.log('PASS registration stores hashes and sends one OTP without creating a user or JWT');

  assert.strictEqual((await signup()).status, 429);
  assert.strictEqual((await resend()).status, 429);
  assert.strictEqual(outbox.length, 1);
  console.log('PASS register and resend share the email cooldown');

  for (let i = 1; i <= 5; i++) {
    const wrong = await verify('000000');
    assert.strictEqual(wrong.status, i === 5 ? 429 : 400);
    assert.strictEqual((await pending()).attempts, i);
  }
  assert.strictEqual((await verify(outbox[0].otp)).status, 429);
  assert.ok(!(await User.findOne({ email })));
  console.log('PASS five incorrect codes block verification, even with the correct code');

  await PendingSignup.updateOne({ email }, { $set: { resendAvailableAt: new Date(0) } });
  assert.strictEqual((await resend()).status, 202);
  const refreshed = await pending();
  assert.strictEqual(refreshed.attempts, 0);
  assert.ok(refreshed.expiresAt > first.expiresAt);
  assert.ok(refreshed.otpHash !== first.otpHash);
  assert.strictEqual(outbox.length, 2);
  console.log('PASS resend replaces the OTP and resets expiry and attempts');

  await PendingSignup.updateOne({ email }, { $set: { expiresAt: new Date(0) } });
  assert.strictEqual((await verify(outbox[1].otp)).status, 400);
  assert.ok(!(await User.findOne({ email })));
  console.log('PASS expired OTP rejected');

  // The TTL monitor may already have deleted the expired challenge.
  const { name, passwordHash, otpHash, resendAvailableAt, expiresAt } = refreshed;
  await PendingSignup.updateOne({ email }, {
    $set: { name, passwordHash, otpHash, resendAvailableAt, expiresAt, attempts: 0 },
  }, { upsert: true });
  const verified = await verify(outbox[1].otp);
  assert.strictEqual(verified.status, 201);
  assert.ok(verified.body.token);
  assert.strictEqual(verified.body.user.email, email);
  assert.strictEqual(verified.body.user.passwordHash, undefined);
  assert.ok(!(await pending()));
  assert.strictEqual((await verify(outbox[1].otp)).status, 400);
  console.log('PASS verified signup creates user, returns JWT and consumes the code once');

  const dup = await req('/api/auth/register', {
    method: 'POST',
    body: { name: 'Rohan Dup', email, password },
  });
  assert.strictEqual(dup.status, 409);
  console.log('PASS POST /api/auth/register rejects duplicate email (409)');

  const raceEmail = `race.${tag}@branchcv.test`;
  createdEmails.push(raceEmail);
  const raceSignup = () => callController(register, { name: 'Race User', email: raceEmail, password });
  const competing = await Promise.all([raceSignup(), raceSignup()]);
  assert.deepStrictEqual(competing.map((r) => r.status).sort(), [202, 429]);
  const sent = outbox.filter((item) => item.email === raceEmail);
  assert.strictEqual(sent.length, 1);
  console.log('PASS concurrent registrations reserve one pending signup and send one code');

  // Another account wins the unique email between OTP delivery and verification.
  const winner = await User.create({ name: 'Existing User', email: raceEmail });
  const collision = await callController(verifySignupOtp, { email: raceEmail, otp: sent[0].otp });
  assert.strictEqual(collision.status, 409);
  assert.ok(!collision.body.token);
  assert.strictEqual(String((await User.findOne({ email: raceEmail }))._id), String(winner._id));
  assert.ok(!(await PendingSignup.findOne({ email: raceEmail })));
  console.log('PASS duplicate User.email during verification returns 409 and consumes the OTP');

  const wrongPw = await req('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'WrongPassword!' },
  });
  assert.strictEqual(wrongPw.status, 401);
  console.log('PASS POST /api/auth/login rejects wrong password (401)');

  const unknownUser = await req('/api/auth/login', {
    method: 'POST',
    body: { email: `missing.${tag}@nit.edu`, password },
  });
  assert.strictEqual(unknownUser.status, 401);
  console.log('PASS POST /api/auth/login rejects unknown email (401)');

  const login = await req('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.strictEqual(login.status, 200);
  assert.ok(login.body.token);
  assert.strictEqual(login.body.user.email, email);
  assert.strictEqual(login.body.user.passwordHash, undefined);
  console.log('PASS POST /api/auth/login succeeds with JWT (200)');

  const meOk = await req('/api/auth/me', { token: login.body.token });
  assert.strictEqual(meOk.status, 200);
  assert.strictEqual(meOk.body.user.email, email);
  assert.strictEqual(meOk.body.user.passwordHash, undefined);
  console.log('PASS GET /api/auth/me succeeds with valid JWT (200)');

  const meNoToken = await req('/api/auth/me');
  assert.strictEqual(meNoToken.status, 401);
  console.log('PASS GET /api/auth/me rejects missing token (401)');

  const meBadToken = await req('/api/auth/me', { token: 'not.a.valid.jwt' });
  assert.strictEqual(meBadToken.status, 401);
  console.log('PASS GET /api/auth/me rejects malformed JWT (401)');

  const expiredToken = jwt.sign(
    { sub: login.body.user._id, email },
    process.env.JWT_SECRET,
    { expiresIn: -10 }
  );
  const meExpired = await req('/api/auth/me', { token: expiredToken });
  assert.strictEqual(meExpired.status, 401);
  assert.strictEqual(meExpired.body.error, 'Token expired');
  console.log('PASS GET /api/auth/me rejects expired JWT (401)');

  const originalVerify = OAuth2Client.prototype.verifyIdToken;
  try {
    OAuth2Client.prototype.verifyIdToken = async () => {
      throw new Error('Bad Google token');
    };
    const badGoogle = await req('/api/auth/google', {
      method: 'POST',
      body: { credential: 'bad-token' },
    });
    assert.strictEqual(badGoogle.status, 401);
    console.log('PASS POST /api/auth/google rejects invalid Google token (401)');

    const googleEmail = `ananya.${tag}@nit.edu`;
    createdEmails.push(googleEmail);
    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({ sub: `google_sub_${tag}`, email: googleEmail, email_verified: false }),
    });
    const unverified = await callController(googleAuth, { credential: 'unverified-email' });
    assert.strictEqual(unverified.status, 401);
    assert.match(unverified.body.error, /not verified/i);
    assert.ok(!unverified.body.token);
    assert.ok(!(await User.findOne({ email: googleEmail })));
    console.log('PASS unverified Google email creates neither a user nor a session');

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: `google_sub_${tag}`,
        email: googleEmail,
        email_verified: true,
        name: 'Ananya Verma',
        picture: 'https://example.com/avatar.png',
      }),
    });
    const gNew = await req('/api/auth/google', {
      method: 'POST',
      body: { credential: 'valid-new-google-token' },
    });
    assert.strictEqual(gNew.status, 200);
    assert.ok(gNew.body.token);
    assert.strictEqual(gNew.body.user.email, googleEmail);
    console.log('PASS POST /api/auth/google creates new user and returns JWT (200)');

    const returning = await req('/api/auth/google', {
      method: 'POST',
      body: { credential: 'valid-new-google-token' },
    });
    assert.strictEqual(returning.status, 200);
    assert.strictEqual(returning.body.user._id, gNew.body.user._id);
    console.log('PASS Google sign-in reuses the account with the same Google ID');

    const gPwLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: googleEmail, password: 'any-password' },
    });
    assert.strictEqual(gPwLogin.status, 401);
    assert.match(gPwLogin.body.error, /Google Sign-In/i);
    console.log('PASS POST /api/auth/login guides Google-only user cleanly (401)');

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: `google_link_${tag}`,
        email,
        email_verified: true,
        name: 'Rohan Sharma',
        picture: 'https://example.com/rohan.png',
      }),
    });
    const gLink = await req('/api/auth/google', {
      method: 'POST',
      body: { credential: 'valid-link-token' },
    });
    assert.strictEqual(gLink.status, 409);
    assert.ok(!gLink.body.token);
    const original = await User.findOne({ email });
    assert.ok(!original.googleId);
    console.log('PASS Google email match cannot silently link a password account');

    const originalFetch = global.fetch;
    try {
      global.fetch = async (url, opts) => {
        const u = String(url);
        if (u.startsWith('https://oauth2.googleapis.com/tokeninfo')) {
          return {
            ok: true,
            json: async () => ({ aud: 'wrong-client-id.apps.googleusercontent.com' }),
          };
        }
        if (u.startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) {
          return { ok: true, json: async () => ({}) };
        }
        return originalFetch(url, opts);
      };
      const badAud = await req('/api/auth/google', {
        method: 'POST',
        body: { accessToken: 'foreign-app-token' },
      });
      assert.strictEqual(badAud.status, 401);
      console.log('PASS POST /api/auth/google rejects accessToken audience mismatch (401)');

      const atEmail = `vikram.${tag}@nit.edu`;
      createdEmails.push(atEmail);
      global.fetch = async (url, opts) => {
        const u = String(url);
        if (u.startsWith('https://oauth2.googleapis.com/tokeninfo')) {
          return {
            ok: true,
            json: async () => ({ aud: process.env.GOOGLE_CLIENT_ID }),
          };
        }
        if (u.startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) {
          return {
            ok: true,
            json: async () => ({
              sub: `google_at_${tag}`,
              email: atEmail,
              email_verified: true,
              name: 'Vikram Singh',
              picture: 'https://example.com/vikram.png',
            }),
          };
        }
        return originalFetch(url, opts);
      };
      const gAt = await req('/api/auth/google', {
        method: 'POST',
        body: { accessToken: 'valid-access-token' },
      });
      assert.strictEqual(gAt.status, 200);
      assert.strictEqual(gAt.body.user.email, atEmail);
      assert.strictEqual(gAt.body.user.googleId, `google_at_${tag}`);
      console.log('PASS POST /api/auth/google accepts verified accessToken (200)');
    } finally {
      global.fetch = originalFetch;
    }
  } finally {
    OAuth2Client.prototype.verifyIdToken = originalVerify;
  }
}

async function main() {
  const createdEmails = [];
  let restoreStore = null;
  if (testUri) {
    console.log('[MODE: test MongoDB]');
    await connectDB(testUri);
    await Promise.all([User.syncIndexes(), PendingSignup.syncIndexes()]);
  } else {
    console.log('[MODE: local in-memory User stub — TEST_MONGO_URI unset]');
    restoreStore = installInMemoryUserStore();
    installPendingStore();
  }

  const outbox = [];
  const nativeFetch = global.fetch;
  process.env.BREVO_API_KEY = 'test-only';
  process.env.BREVO_SENDER_EMAIL = 'test@example.test';
  process.env.BREVO_SENDER_NAME = 'BranchCV';
  global.fetch = async (url, options) => {
    if (String(url).startsWith('http://127.0.0.1:')) return nativeFetch(url, options);
    assert.strictEqual(url, 'https://api.brevo.com/v3/smtp/email');
    assert.strictEqual(options.method, 'POST');
    assert.ok(options.headers['api-key'] === 'test-only');
    const body = JSON.parse(options.body);
    outbox.push({ email: body.to[0].email, otp: body.textContent.match(/\b\d{6}\b/)[0] });
    return { ok: true };
  };

  const server = app.listen(0);
  try {
    const port = server.address().port;
    await runTests(`http://127.0.0.1:${port}`, createdEmails, outbox);
    delete process.env.BREVO_API_KEY;
    await assert.rejects(sendSignupOtp('test@example.test', '000000'), /not configured/);
    console.log('PASS missing Brevo credentials fail without sending');
  } finally {
    global.fetch = nativeFetch;
    server.close();
    if (restoreStore) restoreStore();
    if (testUri) {
      if (createdEmails.length) {
        await PendingSignup.deleteMany({ email: { $in: createdEmails } });
        await User.deleteMany({ email: { $in: createdEmails } });
      }
      await disconnectDB();
      console.log('PASS live test users cleaned up');
    }
  }
}

main().catch((err) => {
  console.error('FAIL verifyAuth:', err);
  process.exit(1);
});
