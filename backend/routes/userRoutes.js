const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const { credentials, registerUser, loginUser, getUser } = require("../controllers/userController");
const { authMiddleware } = require("../middlewares/authMiddleware");
const limit = rateLimit({ windowMs: 60000, limit: 15, message: { error: "Try again in one minute." } });

router.post("/register", limit, credentials, registerUser);
router.post("/login", limit, credentials, loginUser);
router.get("/me", authMiddleware, getUser);

module.exports = router;
