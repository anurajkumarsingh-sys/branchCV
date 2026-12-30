process.env.NODE_ENV = 'test';

const assert = require('assert');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const app = require('../index');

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

async function runTests(baseUrl, createdEmails) {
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

  const { registerSchema } = require('../controllers/authController');
  const account = { name: 'Rohan Sharma', email };
  const boundary = '\u00e9'.repeat(36);
  assert.ok(registerSchema.safeParse({ ...account, password: boundary }).success);
  assert.ok(!registerSchema.safeParse({ ...account, password: boundary + 'a' }).success);
  console.log('PASS registration enforces 72 UTF-8 bytes, including multibyte passwords');

  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: { name: 'Rohan Sharma', email: email.toUpperCase(), password },
  });
  assert.strictEqual(reg.status, 201);
  assert.ok(reg.body.token);
  assert.strictEqual(reg.body.user.email, email);
  assert.strictEqual(reg.body.user.passwordHash, undefined);
  console.log('PASS POST /api/auth/register creates user and returns JWT (201)');

  const dup = await req('/api/auth/register', {
    method: 'POST',
    body: { name: 'Rohan Dup', email, password },
  });
  assert.strictEqual(dup.status, 409);
  console.log('PASS POST /api/auth/register rejects duplicate email (409)');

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
  const testUri = process.env.TEST_MONGO_URI?.trim();

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
  }

  let restoreStore = null;
  if (testUri) {
    console.log('[MODE: test MongoDB]');
    await connectDB(testUri);
    await User.syncIndexes();
  } else {
    console.log('[MODE: local in-memory User stub — TEST_MONGO_URI unset]');
    restoreStore = installInMemoryUserStore();
  }

  const server = app.listen(0);
  try {
    const port = server.address().port;
    await runTests(`http://127.0.0.1:${port}`, createdEmails);
  } finally {
    server.close();
    if (restoreStore) restoreStore();
    if (testUri) {
      if (createdEmails.length) {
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
