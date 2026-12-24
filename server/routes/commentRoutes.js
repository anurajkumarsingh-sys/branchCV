const express = require('express');
const { requireAuth } = require('../middlewares/authMiddleware');
const { requireOwnerOrReviewer } = require('../middlewares/shareAuthMiddleware');
const { validate } = require('../middlewares/validateMiddleware');
const {
  createCommentSchema,
  resolveCommentSchema,
  listBranchComments,
  createComment,
  resolveComment,
  acceptSuggestion,
} = require('../controllers/commentController');

const router = express.Router();

router.get('/repos/:repoId/branches/:branchId/comments', requireAuth, listBranchComments);
router.post(
  '/repos/:repoId/branches/:branchId/comments',
  requireOwnerOrReviewer,
  validate(createCommentSchema),
  createComment
);
router.patch(
  '/comments/:commentId/resolve',
  requireAuth,
  validate(resolveCommentSchema),
  resolveComment
);
router.post('/comments/:commentId/accept-suggestion', requireAuth, acceptSuggestion);

module.exports = router;
