const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const { z } = require('zod');
const User = require('../models/User');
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

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash });
    const token = signAuthToken(user);

    return res.status(201).json({ token, user });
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
  loginSchema,
  googleAuthSchema,
  register,
  login,
  googleAuth,
  me,
  signAuthToken,
};
