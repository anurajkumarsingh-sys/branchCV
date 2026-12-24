const express = require('express');
const { requireAuth } = require('../middlewares/authMiddleware');
const { validate } = require('../middlewares/validateMiddleware');
const {
  createRepoSchema,
  createBranchSchema,
  createRepo,
  listRepos,
  getRepo,
  deleteRepo,
  createBranch,
  compareRefs,
} = require('../controllers/repoController');
const {
  createCommitSchema,
  syncParentSchema,
  listBranchCommits,
  createCommit,
  syncParentBranch,
} = require('../controllers/commitController');

const router = express.Router();

router.post('/', requireAuth, validate(createRepoSchema), createRepo);
router.get('/', requireAuth, listRepos);
router.get('/:repoId', requireAuth, getRepo);
router.delete('/:repoId', requireAuth, deleteRepo);
router.post('/:repoId/branches', requireAuth, validate(createBranchSchema), createBranch);
router.get('/:repoId/branches/:branchId/commits', requireAuth, listBranchCommits);
router.post('/:repoId/branches/:branchId/commits', requireAuth, validate(createCommitSchema), createCommit);
router.post('/:repoId/branches/:branchId/sync-parent', requireAuth, validate(syncParentSchema), syncParentBranch);
router.get('/:repoId/compare', requireAuth, compareRefs);

module.exports = router;
