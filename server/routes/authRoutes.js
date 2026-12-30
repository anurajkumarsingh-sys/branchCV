const express = require('express');
const { validate } = require('../middlewares/validateMiddleware');
const { requireAuth } = require('../middlewares/authMiddleware');
const {
  registerSchema,
  verifySignupSchema,
  resendSignupSchema,
  loginSchema,
  googleAuthSchema,
  register,
  verifySignupOtp,
  resendSignupOtp,
  login,
  googleAuth,
  me,
} = require('../controllers/authController');

const router = express.Router();

router.post('/register', validate(registerSchema), register);
router.post('/verify-signup-otp', validate(verifySignupSchema), verifySignupOtp);
router.post('/resend-signup-otp', validate(resendSignupSchema), resendSignupOtp);
router.post('/login', validate(loginSchema), login);
router.post('/google', validate(googleAuthSchema), googleAuth);
router.get('/me', requireAuth, me);

module.exports = router;
