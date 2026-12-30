const mongoose = require('mongoose');
const { z } = require('zod');
const ResumeRepo = require('../models/ResumeRepo');
const Branch = require('../models/Branch');
const Commit = require('../models/Commit');
const {
  buildCommitData,
  reconstructCommitContent,
  computeBranchSync,
} = require('../services/versionService');
const { loadOwnedRepo } = require('./repoController');

const createCommitSchema = z.object({
  content: z.string({ error: 'Resume content string is required' }),
  message: z
    .string({ error: 'Commit message is required' })
    .trim()
    .min(1, 'Commit message is required')
    .max(200, 'Commit message must be at most 200 characters'),
  expectedHeadCommitId: z.string().nullable().optional(),
  secondParentId: z.string().nullable().optional(),
});

const syncParentSchema = z.object({
  message: z.string().trim().min(1).max(200).optional(),
});

function serializeCommitMeta(commit) {
  return {
    _id: commit._id,
    repoId: commit.repoId,
    branchId: commit.branchId,
    parentId: commit.parentId,
    secondParentId: commit.secondParentId || null,
    depth: commit.depth,
    isSnapshot: commit.isSnapshot,
    message: commit.message,
    authorId: commit.authorId,
    shortHash: commit.shortHash,
    createdAt: commit.createdAt,
  };
}

async function loadBranch(repoId, branchId) {
  if (!mongoose.isValidObjectId(branchId)) {
    const err = new Error('Invalid branch ID');
    err.statusCode = 400;
    throw err;
  }
  const branch = await Branch.findOne({ _id: branchId, repoId });
  if (!branch) {
    const err = new Error('Branch not found');
    err.statusCode = 404;
    throw err;
  }
  return branch;
}

// Forks inherit the source history. A commit's branchId alone cannot establish ancestry.
async function getBranchHistory(branch) {
  const allMeta = await Commit.find({ repoId: branch.repoId })
    .select('-snapshotContent -delta')
    .lean();
  const byId = new Map(allMeta.map((c) => [c._id.toString(), c]));

  const history = [];
  const visited = new Set();
  let cursor = branch.headCommitId ? branch.headCommitId.toString() : null;

  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const commit = byId.get(cursor);
    if (!commit) break;
    history.push(serializeCommitMeta(commit));
    cursor = commit.parentId ? commit.parentId.toString() : null;
  }

  return history;
}

async function listBranchCommits(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const branch = await loadBranch(repo._id, req.params.branchId);

    const history = await getBranchHistory(branch);
    return res.status(200).json({ branch, commits: history });
  } catch (err) {
    next(err);
  }
}

async function getCommit(req, res, next) {
  try {
    const { commitId } = req.params;
    if (!mongoose.isValidObjectId(commitId)) {
      return res.status(400).json({ error: 'Invalid commit ID' });
    }

    const commit = await Commit.findById(commitId).select('-snapshotContent -delta').lean();
    if (!commit) {
      return res.status(404).json({ error: 'Commit not found' });
    }

    await loadOwnedRepo(commit.repoId, req.user._id);
    const content = await reconstructCommitContent(commit._id);

    return res.status(200).json({ commit: serializeCommitMeta(commit), content });
  } catch (err) {
    next(err);
  }
}

async function createCommit(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const branch = await loadBranch(repo._id, req.params.branchId);
    const { content, message, expectedHeadCommitId, secondParentId } = req.body;

    const currentHeadId = branch.headCommitId ? branch.headCommitId.toString() : null;
    if (
      expectedHeadCommitId !== undefined &&
      (expectedHeadCommitId || null) !== currentHeadId
    ) {
      return res.status(409).json({
        error: 'Branch head has moved since you loaded it. Refresh before committing.',
        currentHeadCommitId: currentHeadId,
      });
    }

    let validSecondParent = null;
    if (secondParentId) {
      if (!mongoose.isValidObjectId(secondParentId)) {
        return res.status(400).json({ error: 'Invalid secondParentId' });
      }
      if (!branch.parentBranchName) {
        return res.status(400).json({ error: 'This branch has no parent to merge from' });
      }
      const parent = await Branch.findOne({ repoId: repo._id, name: branch.parentBranchName });
      if (!parent?.headCommitId || !parent.headCommitId.equals(secondParentId)) {
        return res.status(409).json({ error: 'Merge must use the current parent head. Sync again.' });
      }
      if (parent.headCommitId.equals(branch.baseCommitId)) {
        return res.status(409).json({ error: 'Parent changes are already merged' });
      }
      validSecondParent = parent.headCommitId;
    }

    let parentCommit = null;
    let parentContent = '';
    let nextDepth = 0;

    if (branch.headCommitId) {
      parentCommit = await Commit.findById(branch.headCommitId).select('depth').lean();
      if (!parentCommit) {
        return res.status(500).json({ error: 'Branch head commit is missing' });
      }
      parentContent = await reconstructCommitContent(branch.headCommitId);
      nextDepth = parentCommit.depth + 1;
    }

    const commitData = buildCommitData({
      repoId: repo._id,
      branchId: branch._id,
      parentId: branch.headCommitId || null,
      secondParentId: validSecondParent,
      depth: nextDepth,
      parentContent,
      nextContent: content,
      message,
      authorId: req.user._id,
    });

    const newCommit = await Commit.create(commitData);

    const updateFields = { headCommitId: newCommit._id };
    if (validSecondParent && branch.parentBranchName) {
      updateFields.baseCommitId = validSecondParent;
    }

    const updatedBranch = await Branch.findOneAndUpdate(
      { _id: branch._id, headCommitId: branch.headCommitId },
      { $set: updateFields },
      { returnDocument: 'after' }
    );

    if (!updatedBranch) {
      await Commit.deleteOne({ _id: newCommit._id });
      const latest = await Branch.findById(branch._id).select('headCommitId').lean();
      return res.status(409).json({
        error: 'Concurrent commit detected. Refresh before saving again.',
        currentHeadCommitId: latest?.headCommitId?.toString() || null,
      });
    }

    await ResumeRepo.updateOne({ _id: repo._id }, { $set: { updatedAt: new Date() } });

    return res.status(201).json({
      commit: serializeCommitMeta(newCommit),
      branch: updatedBranch,
      content,
    });
  } catch (err) {
    next(err);
  }
}

async function syncParentBranch(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const branch = await loadBranch(repo._id, req.params.branchId);

    if (!branch.parentBranchName) {
      return res.status(400).json({ error: 'This branch has no parent branch to sync from' });
    }

    const parentBranch = await Branch.findOne({ repoId: repo._id, name: branch.parentBranchName });
    if (!parentBranch || !parentBranch.headCommitId) {
      return res.status(404).json({ error: `Parent branch "${branch.parentBranchName}" not found` });
    }

    if (
      branch.baseCommitId &&
      branch.baseCommitId.toString() === parentBranch.headCommitId.toString()
    ) {
      return res.status(200).json({
        status: 'up-to-date',
        message: `Already up to date with ${parentBranch.name}`,
        branch,
      });
    }

    const [baseContent, parentContent, childContent] = await Promise.all([
      branch.baseCommitId ? reconstructCommitContent(branch.baseCommitId) : Promise.resolve(''),
      reconstructCommitContent(parentBranch.headCommitId),
      branch.headCommitId ? reconstructCommitContent(branch.headCommitId) : Promise.resolve(''),
    ]);

    const sync = computeBranchSync(baseContent, parentContent, childContent);

    if (sync.hasConflicts) {
      return res.status(200).json({
        status: 'conflict',
        parentBranchName: parentBranch.name,
        parentHeadCommitId: parentBranch.headCommitId,
        mergedContent: sync.mergedContent,
        conflicts: sync.conflicts,
        stats: sync.stats,
      });
    }

    const parentHeadMeta = await Commit.findById(branch.headCommitId).select('depth').lean();
    const nextDepth = parentHeadMeta ? parentHeadMeta.depth + 1 : 0;
    const message = req.body?.message || `Sync changes from ${parentBranch.name}`;

    const commitData = buildCommitData({
      repoId: repo._id,
      branchId: branch._id,
      parentId: branch.headCommitId,
      secondParentId: parentBranch.headCommitId,
      depth: nextDepth,
      parentContent: childContent,
      nextContent: sync.mergedContent,
      message,
      authorId: req.user._id,
    });

    const mergeCommit = await Commit.create(commitData);

    const updatedBranch = await Branch.findOneAndUpdate(
      { _id: branch._id, headCommitId: branch.headCommitId },
      {
        $set: {
          headCommitId: mergeCommit._id,
          baseCommitId: parentBranch.headCommitId,
        },
      },
      { returnDocument: 'after' }
    );

    if (!updatedBranch) {
      await Commit.deleteOne({ _id: mergeCommit._id });
      return res.status(409).json({
        error: 'Branch head moved during sync. Please retry.',
      });
    }

    await ResumeRepo.updateOne({ _id: repo._id }, { $set: { updatedAt: new Date() } });

    return res.status(200).json({
      status: 'synced',
      parentBranchName: parentBranch.name,
      commit: serializeCommitMeta(mergeCommit),
      branch: updatedBranch,
      content: sync.mergedContent,
      stats: sync.stats,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createCommitSchema,
  syncParentSchema,
  serializeCommitMeta,
  loadBranch,
  getBranchHistory,
  listBranchCommits,
  getCommit,
  createCommit,
  syncParentBranch,
};
