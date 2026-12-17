const User = require("../models/userModel");
const jwt = require("jsonwebtoken");

function session(user) {
  const token = jwt.sign({ userId: String(user._id) }, process.env.JWT_SECRET, { expiresIn: "7d" });
  return { token, email: user.email, id: user._id };
}

exports.credentials = (req, res, next) => {
  const { email, password } = req.body;
  if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    || typeof password !== "string" || !password || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: "Check your email and password (maximum 72 bytes)." });
  }
  req.body.email = email.trim();
  next();
};

exports.registerUser = async (req, res) => {
  const { email, password } = req.body;
  if (password.length < 8) return res.status(400).json({ error: "Use at least 8 characters." });
  try {
    const user = await User.create({ email: email.toLowerCase(), password });
    res.status(201).json(session(user));
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "Email already registered." });
    throw err;
  }
};

exports.loginUser = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select("+password") ||
    (email !== email.toLowerCase() && await User.findOne({ email: email.toLowerCase() }).select("+password"));
  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ error: "Incorrect email or password." });
  }
  res.json(session(user));
};

exports.getUser = async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) return res.status(404).json({ error: "User not found." });
  res.json(user);
};
