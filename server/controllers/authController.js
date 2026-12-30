const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const { z } = require('zod');
const User = require('../models/User');
const PendingSignup = require('../models/PendingSignup');
const { sendSignupOtp } = require('../services/emailService');
const { getJwtSecret } = require('../middlewares/authMiddleware');

const registerSchema = z.object({
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must be at most 100 characters'),
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter a valid email address')),
  password: z
    .string({ error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
      message: 'Password must be at most 72 UTF-8 bytes',
    }),
});

const resendSignupSchema = registerSchema.pick({ email: true });
const verifySignupSchema = resendSignupSchema.extend({
  otp: z.string().regex(/^\d{6}$/, 'Enter a 6-digit code'),
});

const loginSchema = z.object({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter a valid email address')),
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required'),
});

const googleAuthSchema = z
  .object({
    credential: z.string().trim().min(1).optional(),
    accessToken: z.string().trim().min(1).optional(),
  })
  .refine((data) => Boolean(data.credential || data.accessToken), {
    message: 'Google credential or access token is required',
  });

function signAuthToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function verifyGoogleAccessToken(accessToken, clientId) {
  const tokenInfoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
  );
  if (!tokenInfoRes.ok) {
    throw new Error('Invalid or expired Google access token');
  }
  const tokenInfo = await tokenInfoRes.json();
  const audienceMatches = tokenInfo.aud === clientId || tokenInfo.azp === clientId;
  if (!audienceMatches) {
    throw new Error('Google token audience mismatch');
  }

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!profileRes.ok) {
    throw new Error('Could not fetch Google profile');
  }
  const profile = await profileRes.json();
  return {
    sub: profile.sub,
    email: profile.email,
    email_verified: profile.email_verified === true,
    name: profile.name,
    picture: profile.picture || '',
  };
}

const OTP_SECONDS = 600;
const COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const expiredMessage = 'Signup missing or expired. Please sign up again.';
const lockedMessage = 'Too many incorrect codes. Request a new code.';
const cooldownMessage = 'Please wait before requesting another code.';

function hashOtp(email, otp) {
  return crypto.createHmac('sha256', getJwtSecret()).update(`signup:${email}:${otp}`).digest('hex');
}

async function issueSignupOtp(res, email, details) {
  if (await User.findOne({ email })) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const previous = await PendingSignup.findOne({ email });
  const now = new Date();
  if (!details && (!previous || previous.expiresAt <= now)) {
    return res.status(400).json({ error: expiredMessage });
  }
  if (previous && previous.resendAvailableAt > now) {
    const wait = Math.ceil((previous.resendAvailableAt - now) / 1000);
    return res.status(429).json({ error: cooldownMessage, resendCooldownSeconds: wait });
  }

  let otp;
  do {
    otp = String(crypto.randomInt(100000, 1000000));
  } while (previous && hashOtp(email, otp) === previous.otpHash);
  const fields = {
    otpHash: hashOtp(email, otp),
    attempts: 0,
    expiresAt: new Date(now.getTime() + OTP_SECONDS * 1000),
    resendAvailableAt: new Date(now.getTime() + COOLDOWN_SECONDS * 1000),
  };

  // Recheck cooldown on the write so only one concurrent request can send.
  const filter = { email, resendAvailableAt: { $lte: now } };
  if (details) {
    fields.name = details.name;
    fields.passwordHash = await bcrypt.hash(details.password, 10);
  } else {
    filter.otpHash = previous.otpHash;
    filter.expiresAt = { $gt: now };
  }

  let pending;
  try {
    pending = await PendingSignup.findOneAndUpdate(filter, { $set: fields }, {
      upsert: Boolean(details),
      returnDocument: 'after',
      runValidators: true,
    });
  } catch (err) {
    // A competing registration already reserved this unique email.
    if (err.code !== 11000) throw err;
  }
  if (!pending) return res.status(429).json({ error: cooldownMessage });

  try {
    await sendSignupOtp(email, otp);
  } catch (err) {
    // Roll back only this delivery, keeping a previous code usable on resend failure.
    const current = { _id: pending._id, otpHash: fields.otpHash };
    if (previous) {
      const { name, passwordHash, otpHash, attempts, expiresAt, resendAvailableAt } = previous;
      await PendingSignup.updateOne(current, {
        $set: { name, passwordHash, otpHash, attempts, expiresAt, resendAvailableAt },
      });
    } else {
      await PendingSignup.deleteOne(current);
    }
    if (err.code === 'EMAIL_NOT_CONFIGURED' && process.env.NODE_ENV !== 'production') {
      return res.status(503).json({ error: err.message });
    }
    return res.status(503).json({ error: 'Signup email is unavailable. Please try again later.' });
  }

  return res.status(202).json({
    requiresOtp: true,
    email,
    expiresInSeconds: OTP_SECONDS,
    resendCooldownSeconds: COOLDOWN_SECONDS,
  });
}

function register(req, res, next) {
  return issueSignupOtp(res, req.body.email, req.body).catch(next);
}

function resendSignupOtp(req, res, next) {
  return issueSignupOtp(res, req.body.email).catch(next);
}

async function verifySignupOtp(req, res, next) {
  try {
    const { email, otp } = req.body;
    const pending = await PendingSignup.findOne({ email });
    if (!pending || pending.expiresAt <= new Date()) {
      return res.status(400).json({ error: expiredMessage });
    }
    if (pending.attempts >= MAX_ATTEMPTS) {
      return res.status(429).json({ error: lockedMessage });
    }

    // Bind the write to this challenge in case another request replaced it.
    const active = {
      _id: pending._id,
      otpHash: pending.otpHash,
      attempts: { $lt: MAX_ATTEMPTS },
      expiresAt: { $gt: new Date() },
    };
    const actual = Buffer.from(hashOtp(email, otp), 'hex');
    const expected = Buffer.from(pending.otpHash, 'hex');
    if (!crypto.timingSafeEqual(actual, expected)) {
      const updated = await PendingSignup.findOneAndUpdate(active, { $inc: { attempts: 1 } }, {
        returnDocument: 'after',
      });
      if (updated?.attempts >= MAX_ATTEMPTS) {
        return res.status(429).json({ error: lockedMessage });
      }
      return res.status(400).json({ error: 'Incorrect or expired verification code.' });
    }

    // Consume once so only one concurrent request can create the account.
    const verified = await PendingSignup.findOneAndDelete(active);
    if (!verified) return res.status(400).json({ error: expiredMessage });
    const user = await User.create({ name: verified.name, email, passwordHash: verified.passwordHash });
    return res.status(201).json({ token: signAuthToken(user), user });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!user.passwordHash) {
      return res.status(401).json({
        error: 'This account uses Google Sign-In. Please continue with Google.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signAuthToken(user);
    return res.status(200).json({ token, user });
  } catch (err) {
    next(err);
  }
}

async function googleAuth(req, res, next) {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(500).json({ error: 'GOOGLE_CLIENT_ID is not configured on the server' });
    }

    let payload;
    try {
      if (req.body.credential) {
        const client = new OAuth2Client(clientId);
        const ticket = await client.verifyIdToken({
          idToken: req.body.credential,
          audience: clientId,
        });
        payload = ticket.getPayload();
      } else {
        payload = await verifyGoogleAccessToken(req.body.accessToken, clientId);
      }
    } catch {
      return res.status(401).json({ error: 'Invalid or expired Google token' });
    }

    if (!payload || !payload.sub || !payload.email || payload.email_verified !== true) {
      return res.status(401).json({ error: 'Google account email is not verified' });
    }

    const email = payload.email.toLowerCase();
    let user = await User.findOne({ googleId: payload.sub });

    if (!user) {
      // An email match alone doesn't prove ownership of the existing account.
      if (await User.findOne({ email })) {
        return res.status(409).json({ error: 'Email already registered. Use your original sign-in method.' });
      }
      user = await User.create({
        name: payload.name || email.split('@')[0],
        email,
        googleId: payload.sub,
        avatar: payload.picture || '',
      });
    }

    const token = signAuthToken(user);
    return res.status(200).json({ token, user });
  } catch (err) {
    next(err);
  }
}

function me(req, res) {
  return res.status(200).json({ user: req.user });
}

module.exports = {
  registerSchema,
  verifySignupSchema,
  resendSignupSchema,
  loginSchema,
  googleAuthSchema,
  register,
  verifySignupOtp,
  resendSignupOtp,
  login,
  googleAuth,
  me,
  signAuthToken,
};
