async function sendSignupOtp(email, otp) {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const sender = {
    email: process.env.BREVO_SENDER_EMAIL?.trim(),
    name: process.env.BREVO_SENDER_NAME?.trim(),
  };
  if (!apiKey || !sender.email || !sender.name) {
    const err = new Error('Signup email is not configured. Set the three BREVO_* variables on the server.');
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
      signal: controller.signal,
      redirect: 'error',
      body: JSON.stringify({
        sender,
        to: [{ email }],
        subject: 'Verify your BranchCV email',
        textContent: `Your BranchCV signup code is ${otp}. It expires in 10 minutes. Never share this code. If you didn't sign up, ignore this email.`,
      }),
    });
    if (!response.ok) throw new Error('Signup email delivery failed');
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { sendSignupOtp };
