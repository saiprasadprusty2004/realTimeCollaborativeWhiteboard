const mongoose = require("mongoose");

async function connectDB() {
  const { MONGODB_URI, JWT_SECRET } = process.env;
  if (!MONGODB_URI || !JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error("Set MONGODB_URI and a random JWT_SECRET of at least 32 characters.");
  }
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
}

module.exports = connectDB;
