const crypto = require('crypto');
const mongoose = require('mongoose');
const { z } = require('zod');
const ResumeRepo = require('../models/ResumeRepo');
const Branch = require('../models/Branch');
const Commit = require('../models/Commit');
const ShareLink = require('../models/ShareLink');
const { reconstructCommitContent } = require('../services/versionService');
const { loadOwnedRepo } = require('./repoController');
const { getRemappedCommentsForBranch } = require('./commentController');

const DURATION_MS = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

const createShareSchema = z.object({
  branchId: z.string().optional(),
  role: z.enum(['view', 'reviewer']).default('view'),
  duration: z.enum(['24h', '7d', '30d']).default('7d'),
});

async function createShareLink(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const { branchId, role, duration } = req.body;

    let branch;
    if (branchId) {
      if (!mongoose.isValidObjectId(branchId)) {
        return res.status(400).json({ error: 'Invalid branchId' });
      }
      branch = await Branch.findOne({ _id: branchId, repoId: repo._id });
    } else {
      branch = await Branch.findOne({ repoId: repo._id, name: repo.defaultBranchName || 'main' });
    }

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + DURATION_MS[duration]);

    const shareLink = await ShareLink.create({
      token,
      repoId: repo._id,
      branchId: branch._id,
      role,
      expiresAt,
      isRevoked: false,
      createdBy: req.user._id,
    });

    const json = typeof shareLink.toJSON === 'function' ? shareLink.toJSON() : { ...shareLink };
    return res.status(201).json({
      shareLink: { ...json, branchName: branch.name, isExpired: false },
      sharePath: `/share/${token}`,
    });
  } catch (err) {
    next(err);
  }
}

async function listShareLinks(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const [links, branches] = await Promise.all([
      ShareLink.find({ repoId: repo._id }).sort({ createdAt: -1 }).lean(),
      Branch.find({ repoId: repo._id }).select('name').lean(),
    ]);

    const branchMap = new Map(branches.map((b) => [b._id.toString(), b.name]));
    const now = Date.now();

    const shares = links.map((link) => ({
      ...link,
      branchName: branchMap.get(link.branchId.toString()) || 'unknown',
      isExpired: new Date(link.expiresAt).getTime() <= now,
    }));

    return res.status(200).json({ shares });
  } catch (err) {
    next(err);
  }
}

async function revokeShareLink(req, res, next) {
  try {
    const { shareId } = req.params;
    if (!mongoose.isValidObjectId(shareId)) {
      return res.status(400).json({ error: 'Invalid share ID' });
    }

    const shareLink = await ShareLink.findById(shareId);
    if (!shareLink) {
      return res.status(404).json({ error: 'Share link not found' });
    }

    await loadOwnedRepo(shareLink.repoId, req.user._id);

    shareLink.isRevoked = true;
    await shareLink.save();

    return res.status(200).json({ revoked: true, shareLink });
  } catch (err) {
    next(err);
  }
}

async function getSharedView(req, res, next) {
  try {
    const share = req.shareLink;
    const [repo, branch] = await Promise.all([
      ResumeRepo.findById(share.repoId).select('title description defaultBranchName').lean(),
      Branch.findById(share.branchId).lean(),
    ]);

    if (!repo || !branch) {
      return res.status(404).json({ error: 'Shared resume or branch no longer exists' });
    }

    let commit = null;
    let content = '';
    if (branch.headCommitId) {
      const commitDoc = await Commit.findById(branch.headCommitId)
        .select('shortHash createdAt')
        .lean();
      if (commitDoc) {
        commit = {
          _id: commitDoc._id,
          shortHash: commitDoc.shortHash,
          createdAt: commitDoc.createdAt,
        };
        content = await reconstructCommitContent(commitDoc._id);
      }
    }

    const comments = await getRemappedCommentsForBranch(branch, branch.headCommitId);

    return res.status(200).json({
      repo: {
        _id: repo._id,
        title: repo.title,
        description: repo.description,
        defaultBranchName: repo.defaultBranchName,
      },
      branch: {
        _id: branch._id,
        name: branch.name,
        headCommitId: branch.headCommitId,
      },
      commit,
      content,
      role: share.role,
      permissions: {
        canComment: share.role === 'reviewer',
      },
      expiresAt: share.expiresAt,
      comments: comments.map((comment) => ({
        _id: comment._id,
        authorName: comment.authorName,
        lineNumber: comment.lineNumber,
        originalLineNumber: comment.originalLineNumber,
        isOutdated: comment.isOutdated,
        matchType: comment.matchType,
        anchorText: comment.anchorText,
        body: comment.body,
        suggestedText: comment.suggestedText,
        status: comment.status,
        createdAt: comment.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createShareSchema,
  createShareLink,
  listShareLinks,
  revokeShareLink,
  getSharedView,
};
