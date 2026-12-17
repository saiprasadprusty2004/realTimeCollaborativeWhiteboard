const Canvas = require("./models/canvasModel");

const canEdit = (id, user) => ({ _id: id, $or: [{ owner: user }, { shared: user }] });
const validId = id => typeof id === "string" && /^[a-zA-Z0-9_-]{1,70}$/.test(id);
const validTitle = s => typeof s === "string" && s.trim() && s.length <= 80;
const coord = n => Number.isFinite(n) && Math.abs(n) <= 1e6;
const kinds = ["TEXT", "BRUSH", "RECTANGLE", "CIRCLE", "ARROW", "LINE", "NOTE", "ART"];
const color = c => c == null || (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c));

function validElement(e) {
  if (!e || !validId(e.id) || !kinds.includes(e.type) || !color(e.stroke) || !color(e.fill)) return false;
  if (e.size != null && (!Number.isFinite(e.size) || e.size < 1 || e.size > 128)) return false;
  if (e.angle != null && !coord(e.angle)) return false;
  if (e.type === "BRUSH") {
    return Array.isArray(e.points) && e.points.length > 0 && e.points.length <= 12000 &&
      e.points.every(p => coord(p?.x) && coord(p?.y));
  }
  if (![e.x1, e.y1, e.x2, e.y2].every(coord)) return false;
  if (["TEXT", "NOTE", "ART"].includes(e.type)) return typeof e.text === "string" && e.text.length <= 2000;
  return true;
}

function validBoard(elements) {
  return Array.isArray(elements) && elements.length <= 4000 && elements.every(validElement) &&
    new Set(elements.map(e => e.id)).size === elements.length &&
    Buffer.byteLength(JSON.stringify(elements)) <= 800000;
}

// Older boards used array indexes as ids, sometimes duplicated after erasing.
function normalize(elements) {
  return elements.map((e, i) => {
    if (validId(e.id)) return e;
    const item = { ...e, id: "legacy-" + i };
    if (typeof item.size === "string") item.size = Number(item.size);
    if (item.type === "TEXT") item.text ??= "";
    return item;
  });
}

function merge(elements, { put, remove }) {
  const items = new Map(normalize(elements).map(e => [e.id, e]));
  for (const id of remove) items.delete(id);
  for (const e of put) items.set(e.id, e);
  return Array.from(items.values());
}

// Retry against the latest revision if another client saved during the read.
async function edit(id, user, change) {
  if (!Array.isArray(change?.put) || !Array.isArray(change.remove) ||
    !change.put.every(validElement) || !change.remove.every(validId)) return { error: "Invalid drawing." };
  const filter = canEdit(id, user);
  for (let attempt = 0; attempt < 8; attempt++) {
    const board = await Canvas.findOne(filter).select("elements __v").lean();
    if (!board) return { error: "Access denied." };
    const elements = merge(board.elements, change);
    if (!validBoard(elements)) return { error: "Board too large or invalid. Export before reloading." };
    const saved = await Canvas.updateOne({ ...filter, __v: board.__v },
      { $set: { elements }, $inc: { __v: 1 } });
    if (saved.modifiedCount) return { revision: board.__v + 1 };
  }
  return { error: "Board busy. Please retry." };
}

module.exports = { canEdit, validBoard, validTitle, normalize, edit };
