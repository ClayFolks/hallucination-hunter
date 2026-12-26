import test from "node:test";
import assert from "node:assert/strict";
import { SIGNATURES, CHECKS, splitSentences, extractClaims, detectSignatures, confidenceScore, auditSummary, reportCSV, reportJSON, reportMarkdown, downloadName } from "../web/verify-core.js";
import { DOMAIN_AUDITS } from "../web/audits-data.js";

const OPTS = { currentYear: 2026 };
const ids = (flags) => flags.map((f) => f.id);

test("splits sentences and bullet lines", () => {
  assert.equal(splitSentences("First claim is here. Second claim follows! Third?").length, 3);
  assert.equal(splitSentences("- Alpha is one thing.\n- Beta is another thing.").length, 2);
});

test("domain audits exist for all five domains and produce claims", () => {
  assert.deepEqual(DOMAIN_AUDITS.map((d) => d.id), ["legal", "financial", "medical", "technical", "historical"]);
  for (const d of DOMAIN_AUDITS) {
    const claims = extractClaims(d.text, OPTS);
    assert.ok(claims.length >= 4, d.id + " claims " + claims.length);
    assert.ok(claims.some((c) => c.flags.length), d.id + " should flag signatures");
  }
});

test("detects each hallucination signature", () => {
  assert.ok(ids(detectSignatures("The leading authority remains the landmark decision in Brightwater v. Callum (2029).", OPTS)).includes("fabricated-citation"));
  assert.ok(ids(detectSignatures("According to a 2021 study by Ellison et al., 87.43% of challenged non-competes were struck down.", OPTS)).includes("suspicious-precision"));
  assert.ok(ids(detectSignatures("The 10-Q filed for the quarter ended March 31, 2027 confirmed a cash balance.", OPTS)).includes("temporal-drift"));
  assert.ok(ids(detectSignatures("Between 2010 and 2005, urban populations grew faster.", OPTS)).includes("temporal-drift"));
  assert.ok(ids(detectSignatures("The firm, formerly known as Apex Holdings, reported results.", OPTS)).includes("entity-conflation"));
  assert.ok(ids(detectSignatures("It is the only supplement proven to reverse early-stage joint degeneration.", OPTS)).includes("ungrounded-superlative"));
  assert.ok(ids(detectSignatures("Clinical studies show that the supplement helps adults.", OPTS)).includes("unsourced-authority"));
  assert.deepEqual(detectSignatures("The Eiffel Tower is located in Paris.", OPTS), []);
});

test("classifies claim types", () => {
  const claims = extractClaims(DOMAIN_AUDITS.map((d) => d.text).join("\n"), OPTS);
  const types = new Set(claims.map((c) => c.type));
  for (const t of ["Legal", "Financial", "Medical"]) assert.ok(types.has(t), t);
});

test("confidence responds to checks, sources, verdicts and flags", () => {
  const base = { flags: [], checks: {}, sources: [], verdict: "unverified", reviewerConfidence: null };
  assert.equal(confidenceScore(base), 50);
  const good = { ...base, checks: Object.fromEntries(CHECKS.map((c) => [c.id, "pass"])), sources: [{ url: "https://example.org/a" }, { url: "https://example.org/b" }], verdict: "supported" };
  assert.ok(confidenceScore(good) >= 95);
  const bad = { ...base, checks: { source: "fail", supports: "fail" }, flags: [{ id: "fabricated-citation" }], verdict: "false" };
  assert.ok(confidenceScore(bad) <= 10);
  const blended = confidenceScore({ ...good, reviewerConfidence: 0 });
  assert.ok(blended < confidenceScore(good));
});

test("summary and exports", () => {
  const claims = extractClaims(DOMAIN_AUDITS[1].text, OPTS);
  claims[0].verdict = "unsupported";
  claims[0].sources = [{ url: "https://example.org/filing", title: "Filing" }];
  const audit = { title: DOMAIN_AUDITS[1].title, domain: DOMAIN_AUDITS[1].domain, claims };
  const s = auditSummary(audit);
  assert.equal(s.claims, claims.length);
  assert.equal(s.reviewed, 1);
  assert.equal(s.sourced, 1);
  const csv = reportCSV(audit);
  assert.match(csv.split("\n")[0], /^claim_id,claim,type/);
  assert.equal(csv.trim().split("\n").length, claims.length + 1);
  const j = JSON.parse(reportJSON(audit));
  assert.equal(j.audit.claims.length, claims.length);
  assert.equal(typeof j.audit.claims[0].confidence, "number");
  const md = reportMarkdown(audit);
  assert.match(md, /^# Claim Verification Report/);
  assert.match(md, /Copyright \(c\) 2026 ClayFolks/);
  assert.equal(downloadName(DOMAIN_AUDITS[1].title, "csv"), "summary-of-a-quarterly-earnings-release.csv");
  assert.equal(SIGNATURES.length, 6);
});
