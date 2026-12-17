const Canvas = require("../models/canvasModel");
const User = require("../models/userModel");
const { canEdit, validBoard, validTitle, normalize } = require("../board");
const denied = res => res.status(403).json({ error: "Board unavailable or access denied." });

exports.createCanvas = async (req, res) => {
  const { title = "Untitled board", elements = [] } = req.body;
  if (!validTitle(title) || !validBoard(elements)) {
    return res.status(400).json({ error: "Invalid title or drawing. Boards can hold up to 800 KB." });
  }
  const board = await Canvas.create({ owner: req.userId, title, elements });
  res.status(201).json({ canvasId: board.id });
};

exports.getUserCanvases = async (req, res) => {
  const user = req.userId;
  res.json(await Canvas.find({ $or: [{ owner: user }, { shared: user }] })
    .select("title owner createdAt").sort({ createdAt: -1 }));
};

exports.loadCanvas = async (req, res) => {
  const board = await Canvas.findOne(canEdit(req.params.id, req.userId)).lean();
  if (!board) return denied(res);
  board.elements = normalize(board.elements);
  res.json(board);
};

exports.rename = async (req, res) => {
  if (!validTitle(req.body.title)) return res.status(400).json({ error: "Invalid title." });
  const board = await Canvas.findOneAndUpdate({ _id: req.params.id, owner: req.userId },
    { title: req.body.title.trim() }, { returnDocument: "after" });
  if (!board) return denied(res);
  req.app.locals.io.to(board.id).emit("title", board.title);
  res.json({ title: board.title });
};

exports.shareCanvas = async (req, res) => {
  const { email } = req.body;
  const filter = { _id: req.params.id, owner: req.userId };
  if (!await Canvas.exists(filter)) return denied(res);
  const user = typeof email === "string" && (await User.findOne({ email: email.trim() }) ||
    await User.findOne({ email: email.trim().toLowerCase() }));
  if (!user) return res.status(404).json({ error: "Ask them to register first." });
  if (user.id === req.userId) return res.status(400).json({ error: "You already own this board." });
  await Canvas.updateOne(filter, { $addToSet: { shared: user._id } });
  res.json({ message: "Access granted." });
};

exports.members = async (req, res) => {
  const board = await Canvas.findOne({ _id: req.params.id, owner: req.userId })
    .select("shared").populate("shared", "email");
  if (!board) return denied(res);
  res.json(board.shared);
};

exports.unshareCanvas = async (req, res) => {
  const member = req.body.userIdToRemove;
  if (typeof member !== "string" || !/^[a-f0-9]{24}$/.test(member)) return denied(res);
  const board = await Canvas.findOneAndUpdate({ _id: req.params.id, owner: req.userId },
    { $pull: { shared: member } });
  if (!board) return denied(res);
  const sockets = await req.app.locals.io.in(board.id).fetchSockets();
  for (const socket of sockets) if (socket.data.user === member) socket.disconnect(true);
  res.json({ message: "Access removed." });
};

exports.deleteCanvas = async (req, res) => {
  const board = await Canvas.findOneAndDelete({ _id: req.params.id, owner: req.userId });
  if (!board) return denied(res);
  req.app.locals.io.in(board.id).disconnectSockets();
  res.json({ message: "Board deleted." });
};
