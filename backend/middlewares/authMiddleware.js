const jwt = require("jsonwebtoken");

function verify(token) {
  return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
}

function authMiddleware(req, res, next) {
  try {
    req.userId = verify(req.get("Authorization")?.replace(/^Bearer /, "")).userId;
    next();
  } catch {
    res.status(401).json({ error: "Sign in again to continue." });
  }
}

module.exports = { verify, authMiddleware };
