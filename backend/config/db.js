const mongoose = require("mongoose");

function configurationError({ MONGODB_URI: uri, JWT_SECRET: secret }) {
  if (!uri?.trim()) return "MONGODB_URI is missing.";
  if (!secret || secret.trim().length < 32) return "JWT_SECRET must have at least 32 characters.";
  if (!/^mongodb(\+srv)?:\/\//.test(uri) || /[<>\\\s]/.test(uri)) {
    return "Invalid MONGODB_URI. Remove placeholders, quotes and whitespace. URL-encode credentials.";
  }
}

// Driver messages can include credentials. Only send fixed diagnostic text to logs.
function connectionError(error) {
  const failures = [error, error.cause];
  for (const server of error.reason?.servers?.values() || []) {
    failures.push(server.error, server.error?.cause);
  }
  for (const failure of failures) {
    if (!failure) continue;
    if (failure.code === 18 || /auth(entication)? failed|bad auth/i.test(failure.message)) {
      return "MongoDB authentication failed. Check the database user, password and authSource.";
    }
    if (failure.name === "MongoParseError" || failure.name === "URIError") {
      return "Invalid MONGODB_URI. Check the connection string and URL-encode credentials.";
    }
    if (["ENOTFOUND", "ENODATA", "EAI_AGAIN"].includes(failure.code)) {
      return "MongoDB DNS lookup failed. Check the cluster hostname and cluster status.";
    }
  }
  if (error.name === "MongooseServerSelectionError" || error.name === "MongoServerSelectionError") {
    return "No reachable MongoDB server. Check cluster status, TLS and the Atlas project IP access list for Render outbound ranges.";
  }
  return "MongoDB connection failed. Check database connectivity and configuration.";
}

async function connectDB() {
  const issue = configurationError(process.env);
  if (issue) throw new Error(issue);
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  } catch (error) {
    throw new Error(connectionError(error));
  }
}

module.exports = { connectDB, configurationError, connectionError };
