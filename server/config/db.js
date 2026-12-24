const mongoose = require('mongoose');

let listenersAttached = false;

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('error', (err) => {
    console.error(`[db] connection error: ${err.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[db] disconnected from MongoDB');
  });
}

async function connectDB(uri = process.env.MONGO_URI, options = {}) {
  const { maxRetries = 3, retryDelayMs = 2000 } = options;

  if (!uri || (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://'))) {
    throw new Error(
      'MONGO_URI is missing or invalid. Copy server/.env.example to server/.env and set your MongoDB Atlas URI.'
    );
  }

  attachConnectionListeners();

  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const conn = await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 10,
      });
      return conn;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        console.warn(`[db] connect attempt ${attempt}/${maxRetries} failed (${err.message}), retrying...`);
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

  throw lastError;
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDB, disconnectDB };
