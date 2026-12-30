const path = require('path');
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
}
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { getJwtSecret } = require('./middlewares/authMiddleware');
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const repoRoutes = require('./routes/repoRoutes');
const commitRoutes = require('./routes/commitRoutes');
const commentRoutes = require('./routes/commentRoutes');
const shareRoutes = require('./routes/shareRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const allowedOrigin = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');

// Only trust the nearest proxy when deployed behind Render.
if (process.env.NODE_ENV === 'production' && process.env.RENDER === 'true') {
  app.set('trust proxy', 1);
}
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (normalized === allowedOrigin) return callback(null, true);
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Share-Token'],
    maxAge: 600,
  })
);

function perMinute(limit) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again shortly.' },
  });
}

app.use('/api/auth', perMinute(30));
app.post('/api/auth/verify-signup-otp', perMinute(10));
app.post('/api/auth/resend-signup-otp', perMinute(3));
app.get('/api/share/:token', perMinute(60));
app.post('/api/repos/:repoId/branches/:branchId/comments', perMinute(30));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    db: DB_STATES[mongoose.connection.readyState] || 'unknown',
    uptime: Number(process.uptime().toFixed(2)),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/repos', repoRoutes);
app.use('/api/commits', commitRoutes);
app.use('/api', commentRoutes);
app.use('/api', shareRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  const statusCode = err.statusCode || 500;
  const message = statusCode >= 500 ? 'Internal server error' : err.message;
  if (statusCode >= 500) {
    // Route patterns omit share tokens and query strings.
    console.error('[server error]', req.method, req.route?.path || 'unknown route', statusCode, err.name);
  }
  res.status(statusCode).json({ error: message });
});

async function startServer() {
  try {
    getJwtSecret();
    await connectDB();
    app.listen(PORT, () => {
      console.log(`BranchCV API listening on port ${PORT} (origin: ${allowedOrigin})`);
    });
  } catch (err) {
    console.error(`[startup] ${err.message}`);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
