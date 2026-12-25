// Made by Farbod Yekta.
// Hallucination Hunter REST API. Node 20+, no dependencies. Also serves the web app from web/.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSession, scoreHistory, auditSource, CONFIDENCE } from "../web/core.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "web");
const json = async (name) => JSON.parse(await readFile(path.join(root, "data", name), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png" };
const fail = (status, message) => Object.assign(new Error(message), { status });

const rounds = await json("rounds.json");
const checklist = await json("checklist.json");
const known = (await json("known-sources.json")).sources;

const routes = {
  "GET /api/health": () => ({ ok: true }),
  "GET /api/rounds": () => rounds,
  "GET /api/checklist": () => checklist,
  "GET /api/session": (q) => {
    const type = q.get("type") || "mixed";
    if (type !== "mixed" && !Object.hasOwn(rounds.types, type)) throw fail(400, "type must be mixed or one of: " + Object.keys(rounds.types).join(", "));
    return { type, rounds: buildSession(rounds.rounds, type) };
  },
  "POST /api/score": (body) => {
    const ok = Array.isArray(body.history) && body.history.length <= 1000 && body.history.every((h) => h && typeof h.correct === "boolean" && Object.hasOwn(rounds.types, h.type) && CONFIDENCE.includes(h.confidence));
    if (!ok) throw fail(400, "history must be a list of { type, correct, confidence }. Confidence is one of: " + CONFIDENCE.join(", "));
    return scoreHistory(body.history);
  },
  // Only contacts Crossref, OpenAlex, doi.org and archive.org. It never fetches the submitted address itself.
  "POST /api/audit": async (body) => {
    const list = Array.isArray(body.sources) ? body.sources : [body.source];
    if (!list.length || list.length > 10 || !list.every((s) => typeof s === "string" && s.trim() && s.length <= 2000)) throw fail(400, "Send source, or sources with 1 to 10 strings.");
    const results = [];
    for (const s of list) results.push(await auditSource(s, { known }));
    return { results };
  },
};

async function readBody(req) {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 100000) throw fail(413, "Request body is too large.");
  }
  let body;
  try { body = JSON.parse(text || "{}"); } catch { throw fail(400, "Body must be valid JSON."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw fail(400, "Body must be a JSON object.");
  return body;
}

async function serveStatic(pathname, res) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { throw fail(400, "Bad path."); }
  const file = path.join(web, rel.endsWith("/") ? rel + "index.html" : rel);
  if (!file.startsWith(web + path.sep)) throw fail(404, "Not found.");
  const body = await readFile(file).catch(() => { throw fail(404, "Not found."); });
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }).end(body);
}

export const server = http.createServer(async (req, res) => {
  const send = (status, value) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, { "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" }).end();
      return;
    }
    const url = new URL(req.url, "http://localhost");
    const route = routes[req.method + " " + url.pathname];
    if (route) return send(200, await route(req.method === "POST" ? await readBody(req) : url.searchParams));
    if (url.pathname.startsWith("/api/") || !["GET", "HEAD"].includes(req.method)) throw fail(404, "No such endpoint.");
    await serveStatic(url.pathname, res);
  } catch (err) {
    if (!err.status) console.error(err);
    if (!res.headersSent) send(err.status || 500, { error: err.status ? err.message : "Server error." });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => console.log("Listening on http://localhost:" + port));
}
