// Made by Farbod Yekta.
// Hallucination Hunter engine: training sessions, calibration scoring and the live source auditor.

export const CONFIDENCE = [35, 50, 65, 80, 95];

export function shuffle(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Mixed sessions draw evenly from every type. Option order is shuffled and the answer index follows it.
export function buildSession(rounds, type = "mixed", random = Math.random) {
  const types = type === "mixed" ? [...new Set(rounds.map((r) => r.type))] : [type];
  const picked = types.flatMap((t) => shuffle(rounds.filter((r) => r.type === t), random).slice(0, type === "mixed" ? 2 : 8));
  return shuffle(picked, random).map((r) => {
    const order = shuffle(r.options.map((_, i) => i), random);
    return { ...r, options: order.map((i) => r.options[i]), answer: order.indexOf(r.answer) };
  });
}

// history: [{ type, correct, confidence }]. Calibration is 100 minus the mean Brier score scaled to 100.
export function scoreHistory(history) {
  const n = history.length;
  let streak = 0, best = 0;
  for (const h of history) { streak = h.correct ? streak + 1 : 0; best = Math.max(best, streak); }
  const rate = (list) => (list.length ? list.filter((h) => h.correct).length / list.length : null);
  const byType = {};
  for (const h of history) (byType[h.type] ||= []).push(h);
  const brier = n ? history.reduce((sum, h) => sum + (h.confidence / 100 - (h.correct ? 1 : 0)) ** 2, 0) / n : null;
  const said = n ? history.reduce((sum, h) => sum + h.confidence, 0) / n / 100 : null;
  return {
    rounds: n, accuracy: rate(history), averageConfidence: said, calibration: n ? Math.round(100 * (1 - brier)) : null,
    gap: n ? said - rate(history) : null, streak, bestStreak: best,
    byType: Object.fromEntries(Object.entries(byType).map(([t, l]) => [t, { rounds: l.length, accuracy: rate(l) }])),
    buckets: CONFIDENCE.map((c) => { const l = history.filter((h) => h.confidence === c); return { confidence: c, rounds: l.length, accuracy: rate(l) }; }),
  };
}

// ---------- Source auditor ----------

export const normalizeText = (s) => String(s || "").replace(/<[^>]+>/g, "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&amp;/g, "&").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const words = (s) => normalizeText(s).split(" ").filter(Boolean);

export function similarity(a, b) {
  const x = new Set(words(a)), y = new Set(words(b));
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return (2 * both) / (x.size + y.size);
}

export function extractDoi(text) {
  const ax = /arxiv\s*[:.]\s*(\d{4}\.\d{4,5})/i.exec(text) || /arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5})/i.exec(text);
  let m = /10\.\d{4,9}\/[^\s"<>]+/.exec(text);
  if (!m && /%2f/i.test(text)) { try { m = /10\.\d{4,9}\/[^\s"<>]+/.exec(decodeURIComponent(text)); } catch { /* not encoded text */ } }
  if (!m) return ax ? "10.48550/arxiv." + ax[1] : null;
  let d = m[0].replace(/[?#].*$/, "");
  for (;;) {
    const last = d.at(-1);
    if (/[.,;:'\]}]/.test(last)) d = d.slice(0, -1);
    else if (last === ")" && d.split(")").length > d.split("(").length) d = d.slice(0, -1);
    else break;
  }
  return d.toLowerCase();
}

export function classify(text) {
  const input = String(text).trim();
  const doi = extractDoi(input);
  if (doi) return { kind: "doi", input, doi };
  const url = /https?:\/\/[^\s"<>]+/i.exec(input) || /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/i.exec(input);
  if (url) return { kind: "url", input, url: /^https?:/i.test(url[0]) ? url[0].replace(/[.,;)]+$/, "") : "https://" + url[0] };
  return { kind: "title", input };
}

const statedYears = (text) => (text.replace(/https?:\/\/\S+|10\.\d{4,9}\/\S+|arxiv\S*/gi, " ").match(/\b(?:1[6-9]|20)\d\d\b/g) || []).map(Number);
const plainText = (text) => text.replace(/https?:\/\/\S+|(?:doi:?\s*)?10\.\d{4,9}\/\S+|arxiv\s*[:.]\s*\S+/gi, " ");

// How well a record fits what the user pasted, whether that is a bare title or a full citation.
export function matchRecord(input, record) {
  const text = plainText(input), given = words(text), title = words(String(record.title).replace(/^\W*(retracted|withdrawn)( article)?\s*:\s*/i, ""));
  if (!title.length || !given.length) return { title: 0, author: false };
  const inside = (" " + given.join(" ") + " ").includes(" " + title.join(" ") + " ");
  const author = (record.authors || []).some((a) => { const w = words(a).at(-1); return w && w.length > 1 && given.includes(w); });
  let score = similarity(text, title.join(" "));
  // A short title found inside longer text proves little unless an author matches as well.
  if (inside && (title.length >= 5 || author)) score = 1;
  return { title: score, author };
}

const fromCrossref = (m) => ({
  doi: m.DOI?.toLowerCase(), title: String(m.title?.[0] || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " "), year: m.issued?.["date-parts"]?.[0]?.[0] || null,
  authors: (m.author || []).map((a) => a.family || a.name).filter(Boolean).slice(0, 40), source: m["container-title"]?.[0] || m.publisher || "",
  retracted: (m["updated-by"] || []).some((u) => /retraction|removal|withdrawal/i.test(u.type)) || /^\W*(retracted|withdrawn)\b/i.test(m.title?.[0] || ""), via: "Crossref",
});
const fromOpenAlex = (w) => ({
  doi: w.doi?.replace("https://doi.org/", "").toLowerCase(), title: w.title || "", year: w.publication_year || null,
  authors: (w.authorships || []).map((a) => a.author?.display_name).filter(Boolean).slice(0, 40), source: w.primary_location?.source?.display_name || "", retracted: !!w.is_retracted, via: "OpenAlex",
});

const enc = encodeURIComponent;
const OA_FIELDS = "doi,title,publication_year,authorships,primary_location,is_retracted";

// get(url) resolves to { found, data } for 200 and 404, and throws when a service cannot be reached or refuses.
export async function httpGet(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (res.status === 404) return { found: false };
    if (!res.ok) throw new Error("HTTP " + res.status);
    return { found: true, data: await res.json() };
  } finally { clearTimeout(timer); }
}

export async function auditSource(text, { get = httpGet, known = [] } = {}) {
  const item = classify(text);
  const checks = [];
  const ask = async (name, url) => {
    try { const r = await get(url); checks.push({ name, state: r.found ? "answered" : "no record" }); return r; }
    catch { checks.push({ name, state: "unavailable" }); return null; }
  };
  const done = (status, headline, detail, extra) => ({ ...item, status, headline, detail, checks, ...extra });

  if (item.kind === "url") {
    const r = await ask("Wayback Machine", "https://archive.org/wayback/available?url=" + enc(item.url));
    if (!r) return done("unknown", "Could not check this link", "The Wayback Machine did not answer. Try again in a minute.");
    const snap = r.data?.archived_snapshots?.closest;
    if (!snap?.available) return done("caution", "No archived copy found", "That does not mean the page is fake. New and private pages are often missing. Open the link and check who runs the site.");
    const t = snap.timestamp;
    return done("ok", "The page has an archived copy", "The latest snapshot is from " + t.slice(0, 4) + "-" + t.slice(4, 6) + "-" + t.slice(6, 8) + ". The page existed, but you still need to read it.", { link: snap.url.replace(/^http:/, "https:") });
  }

  if (item.kind === "title" && words(item.input).length < 2) return done("unknown", "Add more detail", "Enter a full title, a DOI or a web address.");

  const judge = (record, how) => {
    const m = matchRecord(item.input, record), given = words(plainText(item.input)).length;
    const link = record.doi ? "https://doi.org/" + record.doi : undefined, extra = { record, link };
    if (record.retracted) return done("bad", "This paper was retracted", "The record exists, but the journal withdrew it. Do not use it as evidence.", extra);
    if (item.kind === "doi" && given >= 4 && m.title < 0.6) return done("bad", "The DOI belongs to a different paper", "The DOI is real, but its title does not match what you pasted.", extra);
    const years = statedYears(item.input);
    if (record.year && years.length && !years.some((y) => Math.abs(y - record.year) <= 1)) return done("caution", "Found, but the year is different", "The record says " + record.year + ". Your text says " + years[0] + ".", extra);
    // Anything well beyond the title is probably an author list, so a missing author is worth a warning.
    if (record.authors.length && !m.author && years.length && given > words(record.title).length + 3) return done("caution", "Found, but the authors do not match", "Compare the author names with the record below.", extra);
    return done("ok", how === "offline" ? "Matches the offline list" : "This source exists", how === "offline" ? "The live services did not answer, so this used the short list saved in the app." : given < 2 ? "The DOI leads to the paper below. Compare the title and authors with the citation you were given." : "The details you pasted match the record. Read it to confirm that it supports the claim.", extra);
  };

  if (item.kind === "doi") {
    const cr = await ask("Crossref", "https://api.crossref.org/works/" + enc(item.doi));
    const oa = await ask("OpenAlex", "https://api.openalex.org/works/doi:" + enc(item.doi) + "?select=" + OA_FIELDS);
    const a = cr?.found && cr.data?.message ? fromCrossref(cr.data.message) : null;
    const b = oa?.found && oa.data ? fromOpenAlex(oa.data) : null;
    if (a || b) return judge({ ...(a || b), retracted: !!(a?.retracted || b?.retracted) });
    // Datasets, preprints and theses are often registered outside Crossref, so ask the DOI system itself.
    const reg = await ask("DOI registry", "https://doi.org/api/handles/" + enc(item.doi).replace(/%2F/gi, "/"));
    if (reg?.found && reg.data?.responseCode === 1) return done("caution", "The DOI is registered", "Crossref and OpenAlex have no details for it. Open it and compare the title and authors.", { link: "https://doi.org/" + item.doi });
    const local = known.find((k) => k.doi === item.doi);
    if (local) return judge({ ...local, via: "offline list" }, "offline");
    if (reg && !reg.found) return done("bad", "This DOI does not exist", "The DOI registry has no such number. Check for a typo, then treat the citation as made up.");
    return done("unknown", "Could not check this DOI", "The live services did not answer, and it is not in the offline list. Try again when you are online.");
  }

  const query = plainText(item.input).slice(0, 300);
  const cr = await ask("Crossref", "https://api.crossref.org/works?rows=8&select=DOI,title,author,issued,container-title,publisher&query.bibliographic=" + enc(query));
  const pool = (cr?.data?.message?.items || []).map(fromCrossref);
  const rank = () => pool.filter((r) => r.title).map((r) => ({ r, m: matchRecord(item.input, r) })).sort((x, y) => y.m.title - x.m.title || y.m.author - x.m.author)[0];
  let top = rank(), oa = null;
  if (!top || top.m.title < 0.85) {
    oa = await ask("OpenAlex", "https://api.openalex.org/works?per-page=8&select=" + OA_FIELDS + "&search=" + enc(query.replace(/[^\p{L}\p{N}\s-]/gu, " ")));
    pool.push(...(oa?.data?.results || []).map(fromOpenAlex));
    top = rank();
  } else {
    // The search result has no retraction status, so look the match up by DOI.
    const full = await ask("OpenAlex", "https://api.openalex.org/works/doi:" + enc(top.r.doi) + "?select=doi,is_retracted");
    if (full?.data?.is_retracted) top.r.retracted = true;
  }
  if (top && top.m.title >= 0.85) return judge(top.r);
  const local = known.map((r) => ({ r, m: matchRecord(item.input, r) })).sort((x, y) => y.m.title - x.m.title)[0];
  if (local && local.m.title >= 0.85) return judge({ ...local.r, via: "offline list" }, "offline");
  if (!cr && !oa) return done("unknown", "Could not check this title", "The live services did not answer, and it is not in the offline list. Try again when you are online.");
  if (top && top.m.title >= 0.5) return done("caution", "No exact match", "The closest title is below. Small wording changes are a common sign of an invented citation.", { record: top.r, link: top.r.doi ? "https://doi.org/" + top.r.doi : undefined });
  if (!cr || !oa) return done("caution", "No match, but one service did not answer", "Try again in a minute before you decide.");
  return done("bad", "No matching paper found", "Neither index lists this title. Books, reports and news stories may be missing, so search for the exact title before you decide.");
}
