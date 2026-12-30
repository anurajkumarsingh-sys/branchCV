const mongoose = require('mongoose');
const { z } = require('zod');
const ResumeRepo = require('../models/ResumeRepo');
const Branch = require('../models/Branch');
const Commit = require('../models/Commit');
const Comment = require('../models/Comment');
const ShareLink = require('../models/ShareLink');
const {
  buildCommitData,
  reconstructCommitContent,
} = require('../services/versionService');
const {
  computeLineDiff,
  checkResumeSize,
  attachWordDiffs,
  computeDiffStats,
} = require('../services/diffEngine');

const STARTER_RESUME_TEMPLATE = [
  '# Ananya Verma',
  'B.Tech CSE, 2026 | NIT Allahabad | ananya.verma@example.edu | +91-9876543210 | github.com/ananyav | linkedin.com/in/ananyav',
  '',
  '## Education',
  '- **National Institute of Technology, Allahabad** — B.Tech in Computer Science & Engineering (2022-2026), CGPA: 8.4/10',
  '- **Relevant Coursework:** Data Structures & Algorithms, Operating Systems, DBMS, Computer Networks',
  '',
  '## Experience',
  '- **Software Engineering Intern, FinStack Labs** (May 2025 - Jul 2025)',
  '  - Built REST endpoints in Node.js and PostgreSQL for merchant settlement reports',
  '  - Reduced manual ops reconciliation time by 35% via automated CSV batch validation',
  '',
  '## Projects',
  '- **CampusQueue — Live Lab Assistance Portal** | Node.js, Express, React, MongoDB',
  '  - Developed queue scheduling for 180+ students across 4 weekly DSA lab sessions',
  '  - Added WebSocket status updates to eliminate manual TA roll-call delays',
  '- **LogLens — HTTP Access Log Analyzer** | Java, Spring Boot, SQL',
  '  - Parsed 100k+ structured access log rows with indexed time-range filtering',
  '',
  '## Skills',
  '- **Languages:** Java, C++, JavaScript, SQL',
  '- **Backend & Web:** Node.js, Express, React, REST APIs, MongoDB, PostgreSQL',
  '- **Tools & CS:** Git, Docker, Linux, DSA, OOP, System Design',
  '',
  '## Achievements',
  '- Solved 450+ DSA problems on LeetCode & Codeforces (Specialist, max rating 1460)',
  '- Finalist, Smart India Hackathon 2024 (Top 10 among 120 college teams)',
].join('\n');

const createRepoSchema = z.object({
  title: z
    .string({ error: 'Repository title is required' })
    .trim()
    .min(2, 'Title must be at least 2 characters')
    .max(120, 'Title must be at most 120 characters'),
  description: z.string().trim().max(500).optional().default(''),
  initialContent: z.string().optional(),
});

const createBranchSchema = z.object({
  name: z
    .string({ error: 'Branch name is required' })
    .trim()
    .min(1, 'Branch name is required')
    .max(60, 'Branch name must be at most 60 characters')
    .regex(
      /^[a-zA-Z0-9._/-]+$/,
      'Branch name may only contain letters, numbers, dots, underscores, hyphens, and slashes'
    ),
  sourceBranchId: z.string().optional(),
  sourceBranchName: z.string().trim().optional(),
});

async function loadOwnedRepo(repoId, userId) {
  if (!mongoose.isValidObjectId(repoId)) {
    const err = new Error('Invalid repository ID');
    err.statusCode = 400;
    throw err;
  }
  const repo = await ResumeRepo.findById(repoId);
  if (!repo) {
    const err = new Error('Repository not found');
    err.statusCode = 404;
    throw err;
  }
  if (repo.ownerId.toString() !== userId.toString()) {
    const err = new Error('You do not have access to this repository');
    err.statusCode = 403;
    throw err;
  }
  return repo;
}

async function resolveCompareRef(repoId, ref) {
  const byBranch = await Branch.findOne({ repoId, name: ref });
  if (byBranch) {
    if (!byBranch.headCommitId) {
      const err = new Error(`Branch "${ref}" has no commits`);
      err.statusCode = 404;
      throw err;
    }
    const commit = await Commit.findById(byBranch.headCommitId)
      .select('shortHash depth message createdAt')
      .lean();
    return {
      label: {
        type: 'branch',
        name: byBranch.name,
        branchId: byBranch._id,
        commitId: commit._id,
        shortHash: commit.shortHash,
        depth: commit.depth,
        message: commit.message,
      },
      commitId: commit._id,
    };
  }

  if (mongoose.isValidObjectId(ref)) {
    const commit = await Commit.findOne({ _id: ref, repoId })
      .select('shortHash depth message createdAt')
      .lean();
    if (commit) {
      return {
        label: {
          type: 'commit',
          name: commit.shortHash,
          commitId: commit._id,
          shortHash: commit.shortHash,
          depth: commit.depth,
          message: commit.message,
        },
        commitId: commit._id,
      };
    }
  }

  const err = new Error(`Compare target not found: ${ref}`);
  err.statusCode = 404;
  throw err;
}

async function createRepo(req, res, next) {
  try {
    const { title, description, initialContent } = req.body;
    const starterContent = typeof initialContent === 'string'
      ? initialContent
      : STARTER_RESUME_TEMPLATE;
    checkResumeSize(starterContent);

    const repo = await ResumeRepo.create({
      ownerId: req.user._id,
      title,
      description,
      defaultBranchName: 'main',
    });

    const branch = await Branch.create({
      repoId: repo._id,
      name: 'main',
      parentBranchName: null,
      baseCommitId: null,
    });

    const commitData = buildCommitData({
      repoId: repo._id,
      branchId: branch._id,
      parentId: null,
      depth: 0,
      nextContent: starterContent,
      message: 'Initial resume commit',
      authorId: req.user._id,
    });

    const rootCommit = await Commit.create(commitData);
    branch.headCommitId = rootCommit._id;
    await branch.save();

    return res.status(201).json({
      repo,
      branch,
      initialCommit: {
        _id: rootCommit._id,
        repoId: rootCommit.repoId,
        branchId: rootCommit.branchId,
        parentId: rootCommit.parentId,
        depth: rootCommit.depth,
        isSnapshot: rootCommit.isSnapshot,
        message: rootCommit.message,
        shortHash: rootCommit.shortHash,
        createdAt: rootCommit.createdAt,
      },
      content: starterContent,
    });
  } catch (err) {
    next(err);
  }
}

async function listRepos(req, res, next) {
  try {
    const repos = await ResumeRepo.find({ ownerId: req.user._id })
      .sort({ updatedAt: -1 })
      .lean();

    const repoIds = repos.map((r) => r._id);
    const branches = repoIds.length
      ? await Branch.find({ repoId: { $in: repoIds } }).sort({ createdAt: 1 }).lean()
      : [];

    const headIds = branches.map((b) => b.headCommitId).filter(Boolean);
    const headCommits = headIds.length
      ? await Commit.find({ _id: { $in: headIds } })
          .select('shortHash message depth isSnapshot createdAt')
          .lean()
      : [];
    const commitMap = new Map(headCommits.map((c) => [c._id.toString(), c]));

    const enriched = repos.map((repo) => {
      const repoBranches = branches.filter((b) => b.repoId.toString() === repo._id.toString());
      let latestCommit = null;
      for (const b of repoBranches) {
        const c = b.headCommitId ? commitMap.get(b.headCommitId.toString()) : null;
        if (c && (!latestCommit || new Date(c.createdAt) > new Date(latestCommit.createdAt))) {
          latestCommit = { ...c, branchName: b.name };
        }
      }
      return {
        ...repo,
        branchCount: repoBranches.length,
        branches: repoBranches.map((b) => ({ _id: b._id, name: b.name, parentBranchName: b.parentBranchName })),
        latestCommit,
      };
    });

    return res.status(200).json({ repos: enriched });
  } catch (err) {
    next(err);
  }
}

async function getRepo(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const branches = await Branch.find({ repoId: repo._id }).sort({ createdAt: 1 }).lean();

    return res.status(200).json({ repo, branches });
  } catch (err) {
    next(err);
  }
}

async function deleteRepo(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);

    await Promise.all([
      ShareLink.deleteMany({ repoId: repo._id }),
      Comment.deleteMany({ repoId: repo._id }),
      Commit.deleteMany({ repoId: repo._id }),
      Branch.deleteMany({ repoId: repo._id }),
      ResumeRepo.deleteOne({ _id: repo._id }),
    ]);

    return res.status(200).json({ deleted: true, repoId: repo._id });
  } catch (err) {
    next(err);
  }
}

async function createBranch(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const { name, sourceBranchId, sourceBranchName } = req.body;

    let sourceBranch;
    if (sourceBranchId) {
      if (!mongoose.isValidObjectId(sourceBranchId)) {
        return res.status(400).json({ error: 'Invalid sourceBranchId' });
      }
      sourceBranch = await Branch.findOne({ _id: sourceBranchId, repoId: repo._id });
    } else {
      const targetName = sourceBranchName || repo.defaultBranchName || 'main';
      sourceBranch = await Branch.findOne({ repoId: repo._id, name: targetName });
    }

    if (!sourceBranch) {
      return res.status(404).json({ error: 'Source branch not found' });
    }

    const existing = await Branch.findOne({ repoId: repo._id, name });
    if (existing) {
      return res.status(409).json({ error: `Branch "${name}" already exists` });
    }

    const branch = await Branch.create({
      repoId: repo._id,
      name,
      headCommitId: sourceBranch.headCommitId,
      parentBranchName: sourceBranch.name,
      baseCommitId: sourceBranch.headCommitId,
    });

    return res.status(201).json({ branch });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: `Branch "${req.body.name}" already exists` });
    }
    next(err);
  }
}

async function compareRefs(req, res, next) {
  try {
    const repo = await loadOwnedRepo(req.params.repoId, req.user._id);
    const { from, to } = req.query;

    if (!from || !to) {
      return res.status(400).json({ error: 'Both "from" and "to" query params are required' });
    }

    const [fromRef, toRef] = await Promise.all([
      resolveCompareRef(repo._id, String(from).trim()),
      resolveCompareRef(repo._id, String(to).trim()),
    ]);

    const [fromContent, toContent] = await Promise.all([
      reconstructCommitContent(fromRef.commitId),
      reconstructCommitContent(toRef.commitId),
    ]);

    checkResumeSize(fromContent);
    checkResumeSize(toContent);
    const lineDiff = computeLineDiff(fromContent, toContent);
    const diff = attachWordDiffs(lineDiff);
    const stats = computeDiffStats(lineDiff);

    return res.status(200).json({
      from: fromRef.label,
      to: toRef.label,
      fromContent,
      toContent,
      stats,
      diff,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  STARTER_RESUME_TEMPLATE,
  createRepoSchema,
  createBranchSchema,
  loadOwnedRepo,
  createRepo,
  listRepos,
  getRepo,
  deleteRepo,
  createBranch,
  compareRefs,
};
