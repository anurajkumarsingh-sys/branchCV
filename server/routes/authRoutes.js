const express = require('express');
const { validate } = require('../middlewares/validateMiddleware');
const { requireAuth } = require('../middlewares/authMiddleware');
const {
  registerSchema,
  loginSchema,
  googleAuthSchema,
  register,
  login,
  googleAuth,
  me,
} = require('../controllers/authController');

const router = express.Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/google', validate(googleAuthSchema), googleAuth);
router.get('/me', requireAuth, me);

module.exports = router;
