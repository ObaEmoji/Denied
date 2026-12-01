// Denied - web server (no dependencies).
// Serves the game files, a health check, and the online rooms (WebSockets at /ws).
// The server never runs the game rules. It only hands out room codes, remembers who picked what,
// and passes each player's moves to the others, so every phone plays the same game.
const http = require("http");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;

// ---------- static files ----------
// Only these files are public. Add new game files here.
const FILES = {
  "/": "index.html",
  "/index.html": "index.html",
  "/style.css": "style.css",
  "/game.js": "game.js",
  "/online.js": "online.js",
  "/sound.js": "sound.js",
  "/roster.js": "roster.js",
  "/assets.js": "assets.js",
};
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

// Load every file once at start-up and keep a gzip copy (assets.js is large).
const cache = {};
for (const file of new Set(Object.values(FILES))) {
  const raw = fs.readFileSync(path.join(__dirname, file));
  cache[file] = { raw, gz: zlib.gzipSync(raw, { level: 9 }) };
}

// ICE servers for voice chat. STUN is free. For players on strict mobile networks you may need a
// TURN relay: set TURN_URL (comma separated), TURN_USER and TURN_PASS as Render environment variables.
function iceServers() {
  const list = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  if (process.env.TURN_URL) {
    list.push({
      urls: process.env.TURN_URL.split(",").map((s) => s.trim()).filter(Boolean),
      username: process.env.TURN_USER || "",
      credential: process.env.TURN_PASS || "",
    });
  }
  return { iceServers: list };
}

const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];

  if (url === "/healthz") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    return res.end("ok");
  }
  if (url === "/ice") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify(iceServers()));
  }

  const file = FILES[url];
  if (!file) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    return res.end("Not found");
  }

  const headers = {
    "Content-Type": TYPES[path.extname(file)],
    "Cache-Control": "no-cache",
  };
  const wantsGzip = /\bgzip\b/.test(req.headers["accept-encoding"] || "");
  if (wantsGzip) {
    headers["Content-Encoding"] = "gzip";
    res.writeHead(200, headers);
    return res.end(cache[file].gz);
  }
  res.writeHead(200, headers);
  res.end(cache[file].raw);
});

// ---------- minimal WebSocket (RFC 6455), text frames only ----------
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_FRAME = 64 * 1024;

function frame(opcode, payload) {
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | opcode, len]);
  else if (len < 65536) head = Buffer.from([0x80 | opcode, 126, len >> 8, len & 255]);
  else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([head, payload]);
}

class Sock {
  constructor(socket, onMessage, onClose) {
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.frag = null; // { opcode, parts[] } for fragmented messages
    this.alive = true;
    this.closed = false;
    this.onMessage = onMessage;
    this.onClose = onClose;
    socket.setNoDelay(true);
    socket.on("data", (d) => this.onData(d));
    socket.on("close", () => this.finish());
    socket.on("error", () => this.finish());
  }
  finish() {
    if (this.closed) return;
    this.closed = true;
    try { this.socket.destroy(); } catch (e) {}
    this.onClose();
  }
  send(obj) {
    if (this.closed) return false;
    const s = typeof obj === "string" ? obj : JSON.stringify(obj);
    try { this.socket.write(frame(1, Buffer.from(s))); return true; } catch (e) { return false; }
  }
  ping() { if (!this.closed) try { this.socket.write(frame(9, Buffer.alloc(0))); } catch (e) {} }
  close(code = 1000) {
    if (this.closed) return;
    try {
      const b = Buffer.alloc(2);
      b.writeUInt16BE(code);
      this.socket.write(frame(8, b));
      this.socket.end();
    } catch (e) {}
    setTimeout(() => this.finish(), 200);
  }
  onData(d) {
    this.alive = true;
    this.buf = Buffer.concat([this.buf, d]);
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0, opcode = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) {
        if (b.length < 10) return;
        const big = b.readBigUInt64BE(2);
        if (big > BigInt(MAX_FRAME)) return this.close(1009);
        len = Number(big); off = 10;
      }
      if (len > MAX_FRAME) return this.close(1009);
      if (!masked) return this.close(1002); // browsers always mask
      if (b.length < off + 4 + len) return;
      const mask = b.subarray(off, off + 4);
      const payload = Buffer.from(b.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      this.buf = b.subarray(off + 4 + len);

      if (opcode === 8) return this.close(1000);
      if (opcode === 9) { try { this.socket.write(frame(10, payload)); } catch (e) {} continue; }
      if (opcode === 10) continue;
      let text = null;
      if (opcode === 1 || opcode === 2) {
        if (fin) text = opcode === 1 ? payload.toString("utf8") : null;
        else this.frag = { opcode, parts: [payload] };
      } else if (opcode === 0 && this.frag) {
        this.frag.parts.push(payload);
        if (Buffer.concat(this.frag.parts).length > MAX_FRAME) return this.close(1009);
        if (fin) {
          if (this.frag.opcode === 1) text = Buffer.concat(this.frag.parts).toString("utf8");
          this.frag = null;
        }
      }
      if (text !== null) this.onMessage(text);
    }
  }
}

// ---------- rooms ----------
const MAX_ROOMS = 500;
const GRACE_PLAYING = 60000; // a dropped player has this long to come back mid-game
const GRACE_LOBBY = 30000;
const MAX_LOG = 20000;        // moves kept per game so a reloaded phone can replay the match
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const AVATARS = ["fire", "water", "air", "earth"];
const EMOTES = ["gg", "laugh", "shock", "fire", "clap", "cry", "king", "angry"];
const FIGHTER = /^(fire|water|air|earth|metal|nature|lightning)-[0-3]$/;

const rooms = new Map();

function newCode() {
  for (let n = 0; n < 200; n++) {
    let c = "";
    for (let i = 0; i < 4; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}
function cleanName(s) {
  s = String(s || "").replace(/[\u0000-\u001f<>&"]/g, "").trim().slice(0, 14);
  return s || "Player";
}
function present(room) { return room.players.filter(Boolean); }
function roomView(room) {
  return {
    t: "room", code: room.code, started: room.started, host: room.host, teams: !!room.teams,
    players: present(room).map((p) => ({
      slot: p.slot, name: p.name, av: p.av, bn: p.bn,
      ready: !!p.av && p.bn.length === 3, voice: p.voice, online: !!p.sock,
    })),
  };
}
function toPlayer(p, msg) {
  const s = JSON.stringify(msg);
  if (p.sock && p.sock.send(s)) return;
  if (p.pending.length < 5000) p.pending.push(s); // delivered if they reconnect in time
}
function broadcast(room, msg, exceptSlot) {
  for (const p of present(room)) if (p.slot !== exceptSlot) toPlayer(p, msg);
}
function sendRoom(room) { broadcast(room, roomView(room)); }

function logMsg(room, msg) {
  if (room.log.length >= MAX_LOG) { room.logFull = true; return; }
  room.log.push(msg);
}

function dropPlayer(room, p) {
  if (room.players[p.slot] !== p) return;
  clearTimeout(p.grace);
  room.players[p.slot] = null;
  if (p.sock) { p.sock.detached = true; }
  const rest = present(room);
  if (!rest.length) { rooms.delete(room.code); return; }
  if (room.host === p.slot) room.host = rest[0].slot;
  if (room.started) {
    const msg = { t: "left", slot: p.slot, name: p.name };
    logMsg(room, msg);
    broadcast(room, msg);
  }
  sendRoom(room);
}

function attach(room, p, sock) {
  if (p.sock && p.sock !== sock) { p.sock.detached = true; p.sock.close(1000); }
  clearTimeout(p.grace);
  p.sock = sock;
  sock.player = p;
  sock.room = room;
}

function lostSocket(sock) {
  const p = sock.player, room = sock.room;
  if (!p || !room || sock.detached || p.sock !== sock) return;
  p.sock = null;
  p.voice = false;
  sendRoom(room);
  clearTimeout(p.grace);
  p.grace = setTimeout(() => dropPlayer(room, p), room.started ? GRACE_PLAYING : GRACE_LOBBY);
}

function validPick(room, p, av, bn) {
  if (!AVATARS.includes(av)) return "Pick an Avatar.";
  if (!Array.isArray(bn) || bn.length > 3) return "Bad team.";
  const els = new Set();
  for (const id of bn) {
    if (typeof id !== "string" || !FIGHTER.test(id)) return "Bad fighter.";
    els.add(id.split("-")[0]);
  }
  if (els.size !== bn.length) return "One fighter per element.";
  for (const o of present(room)) {
    if (o === p) continue;
    if (o.av === av) return "Someone just took that Avatar.";
    if (bn.some((id) => o.bn.includes(id))) return "Someone just took one of those fighters.";
  }
  return null;
}

function handle(sock, text) {
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  if (!m || typeof m.t !== "string") return;
  const p = sock.player, room = sock.room;

  if (m.t === "create" || m.t === "join" || m.t === "rejoin") {
    if (p) return;
    if (m.t === "rejoin") {
      const r = rooms.get(String(m.code || "").toUpperCase());
      const q = r && present(r).find((x) => x.token === m.token);
      if (!q) return sock.send({ t: "err", code: "gone", msg: "That room is gone." });
      attach(r, q, sock);
      sock.send({ t: "joined", code: r.code, slot: q.slot, token: q.token });
      const backlog = q.pending; q.pending = [];
      sock.send(roomView(r));
      if (m.fresh) {
        // the page was reloaded and lost the game: send the start and every move so far, and it replays the match
        if (r.started) {
          if (r.logFull || !r.seats) return sock.send({ t: "err", code: "gone", msg: "That match is too long to rejoin." });
          sock.send({ t: "start", seed: r.seed, seats: r.seats, teams: r.teamsAtStart, replay: true });
          sock.send({ t: "replay", msgs: r.log });
        }
      } else {
        for (const s of backlog) sock.send(s);
      }
      sendRoom(r);
      return;
    }
    let r;
    if (m.t === "create") {
      if (rooms.size >= MAX_ROOMS) return sock.send({ t: "err", msg: "Server is busy. Try again soon." });
      const code = newCode();
      if (!code) return sock.send({ t: "err", msg: "Could not make a room." });
      r = { code, players: [null, null, null, null], host: 0, started: false, created: Date.now(), seed: null, seats: null, log: [], logFull: false, teams: false, teamsAtStart: false };
      rooms.set(code, r);
    } else {
      r = rooms.get(String(m.code || "").toUpperCase().trim());
      if (!r) return sock.send({ t: "err", code: "nocode", msg: "No room with that code." });
      if (r.started) return sock.send({ t: "err", msg: "That game already started." });
    }
    const slot = r.players.findIndex((x) => !x);
    if (slot < 0) return sock.send({ t: "err", msg: "That room is full (4 players)." });
    const q = { slot, name: cleanName(m.name), token: crypto.randomBytes(12).toString("hex"),
      sock: null, av: null, bn: [], voice: false, grace: null, pending: [] };
    r.players[slot] = q;
    if (m.t === "create") r.host = slot;
    attach(r, q, sock);
    sock.send({ t: "joined", code: r.code, slot, token: q.token });
    sendRoom(r);
    return;
  }

  if (!p || !room) return;

  if (m.t === "pick") {
    if (room.started) return;
    const err = validPick(room, p, m.av, m.bn || []);
    if (err) { sock.send({ t: "err", code: "pick", msg: err }); return sendRoom(room); }
    p.av = m.av; p.bn = (m.bn || []).slice();
    return sendRoom(room);
  }
  if (m.t === "start") {
    if (room.started || room.host !== p.slot) return;
    const ps = present(room);
    if (ps.length < 2) return sock.send({ t: "err", msg: "You need at least 2 players." });
    if (room.teams && ps.length !== 4) return sock.send({ t: "err", msg: "2v2 needs exactly 4 players." });
    if (ps.some((x) => !x.sock)) return sock.send({ t: "err", msg: "Someone is reconnecting. Wait a moment." });
    if (ps.some((x) => !x.av || x.bn.length !== 3)) return sock.send({ t: "err", msg: "Everyone must finish choosing a team." });
    room.started = true;
    room.seed = crypto.randomInt(1, 2 ** 31);
    room.seats = ps.map((x) => ({ slot: x.slot, name: x.name, av: x.av, bn: x.bn }));
    room.log = []; room.logFull = false; room.teamsAtStart = room.teams;
    broadcast(room, { t: "start", seed: room.seed, seats: room.seats, teams: room.teams });
    return sendRoom(room);
  }
  if (m.t === "act") {
    if (!room.started || typeof m.d !== "object" || !m.d) return;
    logMsg(room, { t: "act", from: p.slot, d: m.d });
    return broadcast(room, { t: "act", from: p.slot, d: m.d }, p.slot);
  }
  if (m.t === "back") { // back to the lobby after a game
    if (!room.started) return;
    room.started = false; room.seed = null; room.seats = null; room.log = []; room.logFull = false;
    return sendRoom(room);
  }
  if (m.t === "teams") {      // the host switches 2v2 mode on or off in the lobby
    if (room.started || room.host !== p.slot) return;
    room.teams = !!m.on;
    return sendRoom(room);
  }
  if (m.t === "emote") {      // a quick reaction: shown to the others, never part of the game
    if (!room.started || !EMOTES.includes(m.e)) return;
    const t = Date.now();
    if (p.lastEmote && t - p.lastEmote < 700) return;
    p.lastEmote = t;
    for (const o of present(room)) if (o !== p && o.sock) o.sock.send({ t: "emote", from: p.slot, e: m.e });
    return;
  }
  if (m.t === "voice") { p.voice = !!m.on; return sendRoom(room); }
  if (m.t === "rtc") {
    const to = room.players[m.to | 0];
    if (to && typeof m.d === "object") toPlayer(to, { t: "rtc", from: p.slot, d: m.d });
    return;
  }
  if (m.t === "leave") {
    sock.detached = true;
    dropPlayer(room, p);
    sock.player = null; sock.room = null;
    return;
  }
}

server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  if (req.url.split("?")[0] !== "/ws" || !key || String(req.headers.upgrade).toLowerCase() !== "websocket") {
    socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
    return socket.destroy();
  }
  const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
    "Sec-WebSocket-Accept: " + accept + "\r\n\r\n"
  );
  const sock = new Sock(socket, (text) => handle(sock, text), () => lostSocket(sock));
});

// Ping everyone so dead connections are noticed and the free Render proxy keeps sockets open.
setInterval(() => {
  for (const room of rooms.values()) {
    for (const p of present(room)) {
      if (!p.sock) continue;
      if (!p.sock.alive) { p.sock.finish(); continue; }
      p.sock.alive = false;
      p.sock.ping();
    }
  }
}, 25000).unref();

server.listen(PORT, () => console.log("Denied is running on port " + PORT));
