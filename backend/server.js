const path = require("node:path");
require("dotenv").config({ path: [path.join(__dirname, ".env.local"), path.join(__dirname, ".env")] });
const http = require("node:http");
const mongoose = require("mongoose");
const express = require("express");
const { Server } = require("socket.io");
const connectDB = require("./config/db");
const Canvas = require("./models/canvasModel");
const { verify } = require("./middlewares/authMiddleware");
const { canEdit, edit, normalize } = require("./board");

function createServer() {
  const app = express();
  if (process.env.RENDER) app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "900kb" }));
  app.get("/healthz", (_, res) => res.sendStatus(mongoose.connection.readyState === 1 ? 200 : 503));
  app.use("/api/users", require("./routes/userRoutes"));
  app.use("/api/canvas", require("./routes/canvasRoutes"));
  app.use("/api", (_, res) => res.status(404).json({ error: "Invalid route." }));
  const dist = path.join(__dirname, "../whiteboard-tutorial/dist");
  app.use(express.static(dist));
  app.get("/{*path}", (_, res) => res.sendFile(path.join(dist, "index.html")));
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    res.status(status).json({ error: status === 413 ? "Board too large." : "Request failed." });
  });

  const server = http.createServer(app);
  const io = new Server(server);
  app.locals.io = io;
  io.use(async (socket, next) => {
    try {
      const { token, id } = socket.handshake.auth;
      const { userId, exp } = verify(token);
      if (typeof id !== "string" || !/^[a-f0-9]{24}$/.test(id) ||
        !await Canvas.exists(canEdit(id, userId))) return next(new Error("Access denied."));
      socket.data = { user: userId, id, exp };
      next();
    } catch {
      next(new Error("Access denied."));
    }
  });

  io.on("connection", async socket => {
    const { user, id, exp } = socket.data;
    const expire = setTimeout(() => socket.disconnect(true), Math.max(0, exp * 1000 - Date.now()));
    const presence = () => io.to(id).emit("presence", io.sockets.adapter.rooms.get(id)?.size || 0);
    socket.on("disconnect", () => {
      clearTimeout(expire);
      socket.to(id).emit("left", socket.id);
      presence();
    });
    socket.join(id);
    try {
      const board = await Canvas.findOne(canEdit(id, user)).lean();
      if (!board) return socket.disconnect(true);
      socket.emit("load", { title: board.title, owner: board.owner, elements: normalize(board.elements), revision: board.__v });
      presence();
    } catch {
      return socket.disconnect(true);
    }
    let lastCursor = 0;
    socket.on("cursor", point => {
      if (Date.now() - lastCursor < 30 || !Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return;
      lastCursor = Date.now();
      socket.to(id).volatile.emit("cursor", { id: socket.id, x: point.x, y: point.y });
    });
    let saving = false;
    socket.on("edit", async (change, ack) => {
      if (typeof ack !== "function") return;
      if (saving) return ack({ error: "Wait for the last edit to save." });
      saving = true;
      try {
        const result = await edit(id, user, change);
        if (!result.error) socket.to(id).emit("patch", {
          put: change.put, remove: change.remove, revision: result.revision
        });
        ack(result);
      } catch {
        ack({ error: "Save failed. Please retry." });
      } finally {
        saving = false;
      }
    });
  });
  return { server, io };
}

if (require.main === module) {
  connectDB().then(() => {
    const port = process.env.PORT || 5000;
    const host = process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";
    createServer().server.listen(port, host, () => console.log("Whiteboard on port", port));
  }).catch(() => {
    console.error("Check MONGODB_URI, JWT_SECRET (at least 32 characters), and database access.");
    process.exit(1);
  });
}
module.exports = createServer;
