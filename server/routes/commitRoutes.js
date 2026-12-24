const express = require('express');
const { requireAuth } = require('../middlewares/authMiddleware');
const { getCommit } = require('../controllers/commitController');

const router = express.Router();

router.use(requireAuth);
router.get('/:commitId', getCommit);

module.exports = router;
