const express = require('express');
const { requireAuth } = require('../middlewares/authMiddleware');
const { requireShareAccess } = require('../middlewares/shareAuthMiddleware');
const { validate } = require('../middlewares/validateMiddleware');
const {
  createShareSchema,
  createShareLink,
  listShareLinks,
  revokeShareLink,
  getSharedView,
} = require('../controllers/shareController');

const router = express.Router();

router.post('/repos/:repoId/share', requireAuth, validate(createShareSchema), createShareLink);
router.get('/repos/:repoId/shares', requireAuth, listShareLinks);
router.delete('/shares/:shareId', requireAuth, revokeShareLink);
router.get('/share/:token', requireShareAccess, getSharedView);

module.exports = router;
