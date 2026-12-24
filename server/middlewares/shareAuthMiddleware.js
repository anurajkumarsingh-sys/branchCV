const ShareLink = require('../models/ShareLink');
const { requireAuth } = require('./authMiddleware');

function extractShareToken(req) {
  if (req.params?.token) return String(req.params.token).trim();
  const headerToken = req.headers['x-share-token'];
  if (headerToken) return String(headerToken).trim();
  if (req.query?.shareToken) return String(req.query.shareToken).trim();
  return '';
}

async function resolveValidShareLink(token) {
  if (!token) {
    const err = new Error('Share token is required');
    err.statusCode = 401;
    throw err;
  }

  const share = await ShareLink.findOne({ token });
  if (!share) {
    const err = new Error('Share link not found');
    err.statusCode = 404;
    throw err;
  }

  if (share.isRevoked) {
    const err = new Error('This share link has been revoked');
    err.statusCode = 410;
    throw err;
  }

  if (new Date(share.expiresAt).getTime() <= Date.now()) {
    const err = new Error('This share link has expired');
    err.statusCode = 410;
    throw err;
  }

  return share;
}

async function requireShareAccess(req, res, next) {
  try {
    const token = extractShareToken(req);
    const share = await resolveValidShareLink(token);
    req.shareLink = share;
    next();
  } catch (err) {
    next(err);
  }
}

async function requireOwnerOrReviewer(req, res, next) {
  const token = extractShareToken(req);
  if (!token) {
    return requireAuth(req, res, next);
  }

  try {
    const share = await resolveValidShareLink(token);

    if (share.role !== 'reviewer') {
      return res.status(403).json({ error: 'View-only share links cannot add comments' });
    }

    if (req.params.repoId && share.repoId.toString() !== req.params.repoId) {
      return res.status(403).json({ error: 'Share link does not grant access to this repository' });
    }

    if (req.params.branchId && share.branchId.toString() !== req.params.branchId) {
      return res.status(403).json({ error: 'Share link does not grant access to this branch' });
    }

    req.shareLink = share;
    req.isShareReviewer = true;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  extractShareToken,
  resolveValidShareLink,
  requireShareAccess,
  requireOwnerOrReviewer,
};
