// Denied - tiny web server (no dependencies).
// Serves the game files and a health check. Online multiplayer (WebSockets) will be added here later.
const http = require("http");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const PORT = process.env.PORT || 3000;

// Only these files are public. Add new game files here.
const FILES = {
  "/": "index.html",
  "/index.html": "index.html",
  "/style.css": "style.css",
  "/game.js": "game.js",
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

const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];

  if (url === "/healthz") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    return res.end("ok");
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

server.listen(PORT, () => console.log("Denied is running on port " + PORT));
