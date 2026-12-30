const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const ResumeRepo = require('../models/ResumeRepo');
const Branch = require('../models/Branch');
const Commit = require('../models/Commit');
const Comment = require('../models/Comment');
const ShareLink = require('../models/ShareLink');
const { buildCommitData } = require('../services/versionService');

const DEMO_EMAIL = 'demo@branchcv.dev';
const DEMO_PASSWORD = 'DemoPass@123';

const MAIN_V0 = [
  '# Rohan Sharma',
  'B.Tech CSE, 2026 | NIT Allahabad | rohan.sharma@example.edu | +91-9876543210 | github.com/rohansharma',
  '',
  '## Education',
  '- **National Institute of Technology, Allahabad** — B.Tech CSE (2022-2026), CGPA: 8.4/10',
  '- **Relevant Coursework:** DSA, Operating Systems, DBMS, Computer Networks',
  '',
  '## Projects',
  '- **CampusQueue — Lab Assistance Portal** | Node.js, Express, React, MongoDB',
  '  - Built live queue management for college DSA lab sessions',
  '- **LogLens — Access Log Analyzer** | Java, Spring Boot, PostgreSQL',
  '  - Improved API performance using database indexing',
  '',
  '## Skills',
  '- **Languages:** Java, C++, JavaScript, SQL',
  '- **Web & DB:** Node.js, Express, React, MongoDB, PostgreSQL',
  '- **Tools:** Git, Linux, Docker',
].join('\n');

const MAIN_V1 = MAIN_V0.replace(
  'github.com/rohansharma',
  'github.com/rohansharma | linkedin.com/in/rohansharma'
);

const MAIN_V2 = [
  ...MAIN_V1.split('\n').slice(0, 7),
  '## Experience',
  '- **Software Engineering Intern, FinStack Labs** (May 2025 - Jul 2025)',
  '  - Built REST endpoints in Node.js and PostgreSQL for merchant settlement reports',
  '  - Cut manual ops reconciliation time by 35% via automated CSV batch validation',
  '',
  ...MAIN_V1.split('\n').slice(7),
].join('\n');

const MAIN_V3 = MAIN_V2.replace(
  'Built live queue management for college DSA lab sessions',
  'Developed WebSocket queue scheduling serving 180+ students across 4 weekly DSA labs'
);

const MAIN_V4 = [
  ...MAIN_V3.split('\n'),
  '',
  '## Achievements',
  '- Solved 480+ DSA problems on LeetCode & Codeforces (Specialist, max rating 1460)',
  '- Finalist, Smart India Hackathon 2024 (Top 10 of 120 teams)',
].join('\n');

const MAIN_V5 = MAIN_V4.replace('CGPA: 8.4/10', 'CGPA: 8.7/10');

const SDE_V1 = MAIN_V4
  .replace(
    'Improved API performance using database indexing',
    'Cut p95 API query latency from 480ms to 95ms using B-Tree indexing on 100k+ log rows'
  )
  .replace('Git, Linux, Docker', 'Git, Linux, Docker, Redis, Kafka');

const SDE_V2 = [
  MAIN_V4.split('\n')[0],
  'Target Role: Software Development Engineer (Backend)',
  ...SDE_V1.split('\n').slice(1),
].join('\n');

const ANALYST_V1 = MAIN_V4
  .replace(
    'Improved API performance using database indexing',
    'Built SQL cohort queries and Python notebooks cutting weekly reporting effort by 35%'
  )
  .replace('Git, Linux, Docker', 'SQL, Python, Pandas, Excel, Power BI, Git');

async function seedCommit({ repoId, branch, parent, nextContent, message, authorId, minutesAgo }) {
  const createdAt = new Date(Date.now() - minutesAgo * 60 * 1000);
  const data = buildCommitData({
    repoId,
    branchId: branch._id,
    parentId: parent ? parent.doc._id : null,
    depth: parent ? parent.doc.depth + 1 : 0,
    parentContent: parent ? parent.content : '',
    nextContent,
    message,
    authorId,
    createdAt,
  });
  const doc = await Commit.create(data);
  branch.headCommitId = doc._id;
  await branch.save();
  return { doc, content: nextContent };
}

async function runSeed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo seeding is disabled in production');
  }
  await connectDB();

  const existingUser = await User.findOne({ email: DEMO_EMAIL });
  if (existingUser) {
    const oldRepos = await ResumeRepo.find({ ownerId: existingUser._id }).select('_id');
    const rids = oldRepos.map((r) => r._id);
    if (rids.length) {
      await Promise.all([
        ShareLink.deleteMany({ repoId: { $in: rids } }),
        Comment.deleteMany({ repoId: { $in: rids } }),
        Commit.deleteMany({ repoId: { $in: rids } }),
        Branch.deleteMany({ repoId: { $in: rids } }),
        ResumeRepo.deleteMany({ _id: { $in: rids } }),
      ]);
    }
    await User.deleteOne({ _id: existingUser._id });
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const user = await User.create({
    name: 'Rohan Sharma',
    email: DEMO_EMAIL,
    passwordHash,
  });

  const repo = await ResumeRepo.create({
    ownerId: user._id,
    title: 'Placements 2026 — Master Resume',
    description: 'B.Tech CSE core resume branched for SDE Backend and Analyst placement drives.',
    defaultBranchName: 'main',
  });

  const mainBranch = await Branch.create({
    repoId: repo._id,
    name: 'main',
    parentBranchName: null,
    baseCommitId: null,
  });

  const m0 = await seedCommit({
    repoId: repo._id,
    branch: mainBranch,
    parent: null,
    nextContent: MAIN_V0,
    message: 'Initial resume draft',
    authorId: user._id,
    minutesAgo: 320,
  });
  const m1 = await seedCommit({
    repoId: repo._id,
    branch: mainBranch,
    parent: m0,
    nextContent: MAIN_V1,
    message: 'Add LinkedIn profile link',
    authorId: user._id,
    minutesAgo: 260,
  });
  const m2 = await seedCommit({
    repoId: repo._id,
    branch: mainBranch,
    parent: m1,
    nextContent: MAIN_V2,
    message: 'Add FinStack summer internship',
    authorId: user._id,
    minutesAgo: 200,
  });
  const m3 = await seedCommit({
    repoId: repo._id,
    branch: mainBranch,
    parent: m2,
    nextContent: MAIN_V3,
    message: 'Quantify CampusQueue active students',
    authorId: user._id,
    minutesAgo: 150,
  });
  const m4 = await seedCommit({
    repoId: repo._id,
    branch: mainBranch,
    parent: m3,
    nextContent: MAIN_V4,
    message: 'Add DSA & SIH achievements section',
    authorId: user._id,
    minutesAgo: 110,
  });
  await seedCommit({
    repoId: repo._id,
    branch: mainBranch,
    parent: m4,
    nextContent: MAIN_V5,
    message: 'Update CGPA to 8.7 after 7th sem result',
    authorId: user._id,
    minutesAgo: 25,
  });

  const sdeBranch = await Branch.create({
    repoId: repo._id,
    name: 'sde-backend',
    headCommitId: m4.doc._id,
    parentBranchName: 'main',
    baseCommitId: m4.doc._id,
  });

  const s1 = await seedCommit({
    repoId: repo._id,
    branch: sdeBranch,
    parent: m4,
    nextContent: SDE_V1,
    message: 'Quantify LogLens latency drop and add Redis/Kafka',
    authorId: user._id,
    minutesAgo: 70,
  });

  await seedCommit({
    repoId: repo._id,
    branch: sdeBranch,
    parent: s1,
    nextContent: SDE_V2,
    message: 'Add backend target role line in header',
    authorId: user._id,
    minutesAgo: 40,
  });

  const analystBranch = await Branch.create({
    repoId: repo._id,
    name: 'analyst-role',
    headCommitId: m4.doc._id,
    parentBranchName: 'main',
    baseCommitId: m4.doc._id,
  });

  const a1 = await seedCommit({
    repoId: repo._id,
    branch: analystBranch,
    parent: m4,
    nextContent: ANALYST_V1,
    message: 'Tailor LogLens and skills for data analyst JDs',
    authorId: user._id,
    minutesAgo: 55,
  });

  const s1Lines = SDE_V1.split('\n');
  const settlementLineIdx = s1Lines.findIndex((l) => l.includes('Built REST endpoints'));
  const queueLineIdx = s1Lines.findIndex((l) => l.includes('WebSocket queue scheduling'));

  await Comment.create({
    repoId: repo._id,
    branchId: sdeBranch._id,
    commitId: s1.doc._id,
    authorName: 'Aman Verma (SDE-2, Senior)',
    lineNumber: settlementLineIdx + 1,
    anchorText: s1Lines[settlementLineIdx],
    body: 'Quantify daily payouts or API throughput here so backend recruiters see scale immediately.',
    suggestedText: '  - Built Node.js + PostgreSQL settlement APIs serving 1.2k daily merchant payouts',
    status: 'open',
  });

  await Comment.create({
    repoId: repo._id,
    branchId: sdeBranch._id,
    commitId: s1.doc._id,
    authorName: 'Priya Menon (Alumna, 2024)',
    lineNumber: queueLineIdx + 1,
    anchorText: s1Lines[queueLineIdx],
    body: 'Strong metric — keep this right at the top of Projects.',
    status: 'resolved',
  });

  const a1Lines = a1.content.split('\n');
  const skillsLineIdx = a1Lines.findIndex((l) => l.includes('Power BI'));
  await Comment.create({
    repoId: repo._id,
    branchId: analystBranch._id,
    commitId: a1.doc._id,
    authorName: 'Neha Nair (Data Analyst, 2024)',
    lineNumber: skillsLineIdx + 1,
    anchorText: a1Lines[skillsLineIdx],
    body: 'Move SQL, Python, and Power BI ahead of web frameworks on this branch for ATS matching.',
    status: 'open',
  });

  const token = crypto.randomBytes(24).toString('hex');
  await ShareLink.create({
    token,
    repoId: repo._id,
    branchId: sdeBranch._id,
    role: 'reviewer',
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    isRevoked: false,
    createdBy: user._id,
  });

  console.log('Seeded BranchCV demo account successfully:');
  console.log(`  Email:       ${DEMO_EMAIL}`);
  console.log(`  Repo:        ${repo.title} (${repo._id})`);
  console.log(`  Branches:    main (6 commits, 2 SNAP), sde-backend (syncable from main), analyst-role`);
  console.log('  Reviewer link available in Share for Review.');

  await disconnectDB();
}

runSeed().catch(async (err) => {
  console.error('[seed] failed:', err.message);
  await disconnectDB();
  process.exit(1);
});
