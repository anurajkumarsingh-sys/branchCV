const mongoose = require('mongoose');
const { z } = require('zod');
const ResumeRepo = require('../models/ResumeRepo');
const Branch = require('../models/Branch');
const Commit = require('../models/Commit');
const Comment = require('../models/Comment');
const { splitLines, joinLines } = require('../services/diffEngine');
const {
  buildCommitData,
  reconstructCommitContent,
} = require('../services/versionService');
const { remapComments } = require('../services/commentRemapper');
const { loadOwnedRepo } = require('./repoController');
const { loadBranch, serializeCommitMeta } = require('./commitController');

const createCommentSchema = z.object({
  lineNumber: z
    .number({ error: 'lineNumber is required' })
    .int('lineNumber must be an integer')
    .min(1, 'lineNumber must be at least 1'),
  body: z
    .string({ error: 'Comment text is required' })
    .trim()
    .min(1, 'Comment text is required')
    .max(2000, 'Comment must be at most 2000 characters'),
  anchorText: z.string().max(500).optional(),
  suggestedText: z.string().max(1000).nullable().optional(),
  authorName: z.string().trim().min(1).max(80).optional(),
  commitId: z.string().optional(),
});

const resolveCommentSchema = z
  .object({
    status: z.enum(['open', 'resolved']).optional(),
  })
  .optional()
  .default({});

async function getRemappedCommentsForBranch(branch, targetCommitId = branch.headCommitId) {
  const rawComments = await Comment.find({ branchId: branch._id }).sort({ createdAt: 1 }).lean();
  if (!rawComments.length || !targetCommitId) return [];

  const targetKey = targetCommitId.toString();
  const targetContent = await reconstructCommitContent(targetCommitId);

  const grouped = new Map();
  for (const comment of rawComments) {
    const key = comment.commitId.toString();
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(comment);
  }

  const results = [];
  for (const [commitKey, group] of grouped.entries()) {
    if (commitKey === targetKey) {
      for (const c of group) {
        results.push({
          ...c,
          originalLineNumber: c.lineNumber,
          isOutdated: false,
          matchType: 'exact',
        });
      }
    } else {
      const oldContent = await reconstructCommitContent(commitKey);
      results.push(...remapComments(group, oldContent, targetContent));
    }
  }

  results.sort((a, b) => {
    if (a.lineNumber !== b.lineNumber) return a.lineNumber - b.lineNumber;
    return new Date(a.createdAt) - new Date(b.createdAt);
  });

  return results;
}

async function listBranchComments(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const branch = await loadBranch(repo._id, req.params.branchId);

    let targetCommitId = branch.headCommitId;
    if (req.query.commitId) {
      if (!mongoose.isValidObjectId(req.query.commitId)) {
        return res.status(400).json({ error: 'Invalid commitId query param' });
      }
      const commit = await Commit.findOne({ _id: req.query.commitId, repoId: repo._id })
        .select('_id')
        .lean();
      if (!commit) {
        return res.status(404).json({ error: 'Commit not found in this repository' });
      }
      targetCommitId = commit._id;
    }

    const comments = await getRemappedCommentsForBranch(branch, targetCommitId);
    return res.status(200).json({ comments, targetCommitId });
  } catch (err) {
    next(err);
  }
}

async function createComment(req, res, next) {
  try {
    const { repoId, branchId } = req.params;
    const { lineNumber, body, suggestedText, authorName, commitId } = req.body;

    let repo;
    if (req.isShareReviewer) {
      if (!mongoose.isValidObjectId(repoId)) {
        return res.status(400).json({ error: 'Invalid repository ID' });
      }
      repo = await ResumeRepo.findById(repoId);
      if (!repo) return res.status(404).json({ error: 'Repository not found' });
    } else {
      repo = await loadOwnedRepo(repoId, req.user._id);
    }

    const branch = await loadBranch(repo._id, branchId);
    if (!branch.headCommitId) {
      return res.status(400).json({ error: 'Cannot comment on a branch with no commits' });
    }

    const resolvedAuthorName = req.isShareReviewer
      ? authorName
      : (authorName || req.user.name);
    if (!resolvedAuthorName) {
      return res.status(400).json({ error: 'Reviewer name is required' });
    }

    let targetCommitId = branch.headCommitId;
    if (commitId) {
      if (!mongoose.isValidObjectId(commitId)) {
        return res.status(400).json({ error: 'Invalid commitId' });
      }
      const commit = await Commit.findOne({ _id: commitId, repoId: repo._id }).select('_id').lean();
      if (!commit) {
        return res.status(404).json({ error: 'Target commit not found' });
      }
      targetCommitId = commit._id;
    }

    const targetContent = await reconstructCommitContent(targetCommitId);
    const lines = splitLines(targetContent);
    if (lines.length > 0 && lineNumber > lines.length) {
      return res.status(400).json({
        error: `Line ${lineNumber} exceeds document length (${lines.length} lines)`,
      });
    }

    const snapshotLine = req.body.anchorText !== undefined
      ? req.body.anchorText
      : (lines[lineNumber - 1] ?? '');

    const comment = await Comment.create({
      repoId: repo._id,
      branchId: branch._id,
      commitId: targetCommitId,
      authorName: resolvedAuthorName,
      authorId: req.isShareReviewer ? null : req.user._id,
      lineNumber,
      anchorText: snapshotLine.slice(0, 500),
      body,
      suggestedText: suggestedText !== undefined ? suggestedText : null,
      status: 'open',
    });

    const json = typeof comment.toJSON === 'function' ? comment.toJSON() : { ...comment };
    return res.status(201).json({
      comment: {
        ...json,
        originalLineNumber: json.lineNumber,
        isOutdated: false,
        matchType: 'exact',
      },
    });
  } catch (err) {
    next(err);
  }
}

async function resolveComment(req, res, next) {
  try {
    const { commentId } = req.params;
    if (!mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ error: 'Invalid comment ID' });
    }

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    await loadOwnedRepo(comment.repoId, req.user._id);

    const requestedStatus = req.body?.status;
    comment.status = requestedStatus || (comment.status === 'open' ? 'resolved' : 'open');
    await comment.save();

    return res.status(200).json({ comment });
  } catch (err) {
    next(err);
  }
}

async function acceptSuggestion(req, res, next) {
  try {
    const { commentId } = req.params;
    if (!mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ error: 'Invalid comment ID' });
    }

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    const repo = await loadOwnedRepo(comment.repoId, req.user._id);

    if (comment.suggestedText === null || comment.suggestedText === undefined) {
      return res.status(400).json({ error: 'This comment does not include a suggested replacement line' });
    }

    const branch = await loadBranch(repo._id, comment.branchId);
    if (!branch.headCommitId) {
      return res.status(400).json({ error: 'Branch has no commits' });
    }

    const headCommit = await Commit.findById(branch.headCommitId).select('depth').lean();
    if (!headCommit) {
      return res.status(500).json({ error: 'Branch head commit is missing' });
    }

    const headContent = await reconstructCommitContent(branch.headCommitId);
    let targetLine = comment.lineNumber;

    if (comment.commitId.toString() !== branch.headCommitId.toString()) {
      const oldContent = await reconstructCommitContent(comment.commitId);
      const [remapped] = remapComments([comment], oldContent, headContent);
      if (remapped.isOutdated) {
        return res.status(409).json({
          error: 'Cannot auto-apply suggestion because the anchored line was deleted or changed',
        });
      }
      targetLine = remapped.lineNumber;
    }

    const lines = splitLines(headContent);
    if (targetLine < 1 || targetLine > lines.length) {
      return res.status(409).json({ error: 'Target line no longer exists in the branch head' });
    }

    lines[targetLine - 1] = comment.suggestedText;
    const nextContent = joinLines(lines);

    const commitData = buildCommitData({
      repoId: repo._id,
      branchId: branch._id,
      parentId: branch.headCommitId,
      depth: headCommit.depth + 1,
      parentContent: headContent,
      nextContent,
      message: `Apply suggestion from ${comment.authorName} (line ${targetLine})`,
      authorId: req.user._id,
    });

    const newCommit = await Commit.create(commitData);

    const updatedBranch = await Branch.findOneAndUpdate(
      { _id: branch._id, headCommitId: branch.headCommitId },
      { $set: { headCommitId: newCommit._id } },
      { returnDocument: 'after' }
    );

    if (!updatedBranch) {
      await Commit.deleteOne({ _id: newCommit._id });
      return res.status(409).json({
        error: 'Branch head moved while applying suggestion. Please retry.',
      });
    }

    comment.status = 'resolved';
    await comment.save();
    await ResumeRepo.updateOne({ _id: repo._id }, { $set: { updatedAt: new Date() } });

    return res.status(200).json({
      commit: serializeCommitMeta(newCommit),
      branch: updatedBranch,
      content: nextContent,
      comment,
      appliedLineNumber: targetLine,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createCommentSchema,
  resolveCommentSchema,
  getRemappedCommentsForBranch,
  listBranchComments,
  createComment,
  resolveComment,
  acceptSuggestion,
};
