"use strict";
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const PORT = process.env.PORT || 3000;
// Comma-separated list of sites allowed to connect, e.g. "https://yourname.github.io".
// Leave unset to allow any site (fine for testing, not recommended in production).
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || "")
  .split(",").map((s) => s.trim()).filter(Boolean);
const MAX_PER_ROOM = Math.max(2, parseInt(process.env.MAX_PER_ROOM, 10) || 6);
// Same ids the front end uses: "general" and "h0".."h18".
const ROOM_RE = /^(general|h(1[0-8]|[0-9]))$/;

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: ALLOWED_ORIGIN.length ? ALLOWED_ORIGIN : "*", methods: ["GET", "POST"] },
  maxHttpBufferSize: 1e5,
});

const rooms = new Map(); // roomId -> Map(socketId -> nickname)

app.get("/", (req, res) => res.send("Chismisan Hub signaling server is online."));
app.get("/healthz", (req, res) => res.json({ ok: true, rooms: rooms.size }));

function leaveRoom(socket) {
  const room = socket.data.room;
  if (!room) return;
  socket.data.room = null;
  socket.leave(room);
  socket.to(room).emit("video:peer-left", { id: socket.id });
  const members = rooms.get(room);
  if (!members) return;
  members.delete(socket.id);
  if (members.size === 0) rooms.delete(room);
  else io.to(room).emit("video:count", { count: members.size });
}

io.on("connection", (socket) => {
  socket.on("video:join", (payload) => {
    const { roomId, nickname } = payload || {};
    const room = String(roomId || "");
    const name = String(nickname || "").trim().slice(0, 20);
    if (!ROOM_RE.test(room) || !name) return;

    if (socket.data.room === room) return; // already in this room
    leaveRoom(socket); // never be in two rooms at once

    let members = rooms.get(room);
    if (members && members.size >= MAX_PER_ROOM) {
      socket.emit("video:full", { max: MAX_PER_ROOM });
      return;
    }
    if (!members) { members = new Map(); rooms.set(room, members); }

    socket.data.room = room;
    socket.data.nickname = name;
    socket.join(room);
    const peers = [...members.entries()].map(([id, n]) => ({ id, nickname: n }));
    socket.emit("video:peers", peers);
    members.set(socket.id, name);
    socket.to(room).emit("video:peer-joined", { id: socket.id, nickname: name });
    io.to(room).emit("video:count", { count: members.size });
  });

  socket.on("video:signal", (payload) => {
    const { to, signal } = payload || {};
    const room = socket.data.room;
    if (!room || typeof to !== "string" || !signal || typeof signal !== "object") return;
    // Only relay to someone who is in the same room as the sender.
    const members = rooms.get(room);
    if (!members || !members.has(to)) return;
    io.to(to).emit("video:signal", { from: socket.id, signal });
  });

  socket.on("video:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

if (require.main === module) {
  server.listen(PORT, () => console.log("Chismisan signaling server listening on", PORT));
}
module.exports = { server, io };
