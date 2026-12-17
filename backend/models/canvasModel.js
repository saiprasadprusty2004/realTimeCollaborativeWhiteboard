const mongoose = require("mongoose");
const { ObjectId, Mixed } = mongoose.Schema.Types;

const schema = new mongoose.Schema({
  title: { type: String, default: "Untitled board", maxlength: 80 },
  owner: { type: ObjectId, ref: "User", required: true, index: true },
  shared: [{ type: ObjectId, ref: "User", index: true }],
  elements: [Mixed],
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Canvas", schema);
