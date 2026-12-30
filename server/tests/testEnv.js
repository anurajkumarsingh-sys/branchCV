const crypto = require('node:crypto');

// Load before the application so dotenv and the normal database are never used.
process.env.NODE_ENV = 'test';
delete process.env.MONGO_URI;
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
}
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

const testUri = process.env.TEST_MONGO_URI?.trim();
if (testUri && !/^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/[\w-]+_test$/.test(testUri)) {
  throw new Error('TEST_MONGO_URI must point to a local database ending in _test');
}

module.exports = { testUri };
