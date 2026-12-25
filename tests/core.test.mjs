// Made by Farbod Yekta.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSession, scoreHistory, extractDoi, classify, similarity, auditSource } from "../web/core.js";

const read = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url)));
const { rounds, types } = read("rounds.json");
const known = read("known-sources.json").sources;
const crossref = (o) => ({ found: true, data: { message: { DOI: "10.1/x", title: ["A careful study of river stones"], issued: { "date-parts": [[2020]] }, author: [{ family: "Rivera" }], "container-title": ["Stones"], ...o } } });
const only = (map) => async (url) => { for (const [k, v] of Object.entries(map)) if (url.includes(k)) return v; return { found: false }; };
const offline = async () => { throw new Error("offline"); };

test("every round is well formed", () => {
  assert.equal(new Set(rounds.map((r) => r.id)).size, rounds.length);
  for (const r of rounds) { assert.ok(types[r.type]); assert.ok(r.answer >= 0 && r.answer < r.options.length); assert.ok(r.why && r.habit); if (r.type === "quote") for (const o of r.options) if (!o.startsWith("Nothing")) assert.ok(r.exhibit.quote.toLowerCase().includes(o.toLowerCase()), r.id + " " + o); }
});
test("shuffled sessions keep the right answer", () => {
  for (let k = 0; k < 50; k++) {
    const s = buildSession(rounds);
    assert.equal(s.length, 8);
    for (const r of s) { const o = rounds.find((x) => x.id === r.id); assert.deepEqual(r.options[r.answer], o.options[o.answer]); }
  }
});
test("scoring", () => {
  const h = (correct, confidence) => ({ type: "stat", correct, confidence });
  const s = scoreHistory([h(true, 95), h(true, 95), h(false, 95), h(true, 50)]);
  assert.equal(s.accuracy, 0.75); assert.equal(s.streak, 1); assert.equal(s.bestStreak, 2);
  assert.equal(s.calibration, Math.round(100 * (1 - (0.0025 * 2 + 0.9025 + 0.25) / 4)));
  assert.equal(scoreHistory([]).accuracy, null);
});
test("DOI extraction", () => {
  assert.equal(extractDoi("see https://doi.org/10.1038/nature14539."), "10.1038/nature14539");
  assert.equal(extractDoi("(doi:10.1016/S0140-6736(97)11096-0)"), "10.1016/s0140-6736(97)11096-0");
  assert.equal(extractDoi("arXiv:1706.03762"), "10.48550/arxiv.1706.03762");
  assert.equal(extractDoi("no doi here"), null);
  assert.equal(classify("www.example.com/a").kind, "url"); assert.equal(classify("Deep learning").kind, "title");
  assert.ok(similarity("The Río flows north", "the rio flows north") === 1);
});
test("auditor verdicts", async () => {
  const get = only({ crossref: crossref() });
  const st = async (t, g = get) => (await auditSource(t, { get: g, known })).status;
  assert.equal(await st("10.1000/x"), "ok");
  assert.equal(await st("Rivera (2020). A careful study of river stones. doi:10.1000/x"), "ok");
  assert.equal(await st("Moon cheese improves memory in adults. doi:10.1000/x"), "bad");
  assert.equal(await st("Rivera (1999). A careful study of river stones. doi:10.1000/x"), "caution");
  assert.equal(await st("10.1000/x", only({ crossref: crossref({ "updated-by": [{ type: "retraction" }] }) })), "bad");
  assert.equal(await st("10.9999/none", async () => ({ found: false })), "bad");
  assert.equal(await st("10.9999/data", only({ "doi.org/api": { found: true, data: { responseCode: 1 } } })), "caution");
  assert.equal(await st("https://example.com", only({ archive: { found: true, data: { archived_snapshots: {} } } })), "caution");
});
test("title search", async () => {
  const items = { found: true, data: { message: { items: [crossref().data.message] } } };
  const r = await auditSource("A careful study of river stones", { get: only({ "crossref.org/works?": items }), known });
  assert.equal(r.status, "ok");
  assert.equal((await auditSource("Quantum bananas cure boredom fast", { get: async () => ({ found: true, data: { message: { items: [] }, results: [] } }), known })).status, "bad");
});
test("offline fallback never calls a source fake", async () => {
  assert.equal((await auditSource("10.1038/nature14539", { get: offline, known })).status, "ok");
  assert.equal((await auditSource("The spread of true and false news online", { get: offline, known })).status, "ok");
  assert.equal((await auditSource("10.1016/S0140-6736(97)11096-0", { get: offline, known })).status, "bad");
  assert.equal((await auditSource("10.5555/unknown", { get: offline, known })).status, "unknown");
  assert.equal((await auditSource("Some paper nobody saved", { get: offline, known })).status, "unknown");
});
