// Made by Farbod Yekta.
import { CONFIDENCE, buildSession, scoreHistory, auditSource } from "./core.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids.filter((k) => k !== null && k !== undefined && k !== false)); return n; };
const pct = (n) => Math.round(n * 100) + "%";
const KEY = "hallucination-hunter";
let mem = {};
try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage can be blocked */ }
mem = { history: Array.isArray(mem.history) ? mem.history : [], checks: Array.isArray(mem.checks) ? mem.checks : [] };
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* storage can be blocked */ } };
let rounds, checklist, known = [], session = null;

// ---------- ClayFolks Pro gate ----------
let pro = null;
function isPro() { return Boolean(pro && pro.isUnlocked()); }
function needPro(name) { return pro ? pro.requirePro(name) : false; }
function applyProGating() {
  const G = window.ClayFolksGate;
  if (!G) return;
  const lk = !isPro();
  for (const a of document.querySelectorAll("nav a")) {
    G.markTab(a, lk && ["#audit", "#record"].includes(a.getAttribute("href")));
  }
  for (const b of $("typeList").querySelectorAll("button")) G.markTab(b, lk);
  const blocks = [
    [$("audit"), "Live Citation Auditor", "Check up to 10 paper titles, citations, DOIs or web addresses against Crossref, OpenAlex, DOI.org and the Wayback Machine with Pro."],
    [$("record"), "My Record & Calibration", "Track accuracy, streaks, calibration and skill breakdowns, and export your record, with Pro."],
  ];
  for (const [host, title, text] of blocks) {
    if (!host) continue;
    if (lk) G.overlay(host, title, text); else G.removeOverlay(host);
  }
}

// ---------- Charts ----------
function chartSvg(c) {
  const W = 640, H = 300, L = 72, R = 24, T = 20, B = 36, n = c.values.length;
  const y = (v) => { const t = (v - c.min) / (c.max - c.min); return c.invert ? T + t * (H - T - B) : T + (1 - t) * (H - T - B); };
  const x = (i) => (c.kind === "bar" ? L + ((i + 0.5) / n) * (W - L - R) : c.x ? L + 20 + ((c.x[i] - c.x[0]) / (c.x.at(-1) - c.x[0])) * (W - L - R - 40) : L + 20 + (i / (n - 1)) * (W - L - R - 40));
  const span = c.max - c.min, step = [1, 5, 10, 20, 50, 100].find((s) => span / s <= 6) || 100;
  let s = "";
  for (let v = c.min; v <= c.max; v += step) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#d5dcdf"/><text x="' + (L - 10) + '" y="' + (y(v) + 5) + '" text-anchor="end">' + v + (c.unit || "") + "</text>";
  if (c.kind === "bar") c.values.forEach((v, i) => { const w = Math.min(130, ((W - L - R) / n) * 0.55); s += '<rect x="' + (x(i) - w / 2) + '" y="' + y(v) + '" width="' + w + '" height="' + (y(c.min) - y(v)) + '" fill="' + (i ? "#1262c4" : "#7e8d95") + '"/>'; });
  else s += '<polyline fill="none" stroke="#1262c4" stroke-width="4" points="' + c.values.map((v, i) => x(i) + "," + y(v)).join(" ") + '"/>' + c.values.map((v, i) => '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="5" fill="#1262c4"/>').join("");
  c.labels.forEach((t, i) => { if (c.x && i > 2 && i < n - 1) return; if (c.x && i === 2) return; s += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + t + "</text>"; });
  if (c.x) s += '<text x="' + x(2) + '" y="' + (H - 8) + '" text-anchor="end">2020</text>';
  return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + (c.kind === "bar" ? "Bar" : "Line") + " chart. " + c.labels.map((t, i) => t + ": " + c.values[i] + (c.unit || "")).join(", ") + ". Axis runs from " + c.min + " to " + c.max + (c.invert ? ", with the lowest value at the top" : "") + '.">' + s + "</svg>";
}

// ---------- Training ----------
function exhibit(r, open) {
  const e = r.exhibit;
  if (!e) return null;
  const box = el("div", { className: "sheet" });
  if (e.quote) {
    const q = el("blockquote"), phrase = r.options[r.answer], at = e.quote.toLowerCase().indexOf(phrase.toLowerCase());
    if (open && at >= 0) q.append("“" + e.quote.slice(0, at), el("mark", { textContent: e.quote.slice(at, at + phrase.length) }), e.quote.slice(at + phrase.length) + "”");
    else q.textContent = "“" + e.quote + "”";
    box.append(q, el("p", { className: "from", textContent: e.label }));
  } else if (e.claim) {
    box.append(el("p", { className: "from", textContent: "The source says" }), el("p", { className: "src", textContent: e.source }), el("p", { className: "from", textContent: "The post says" }), el("p", { className: "claim", textContent: e.claim }));
  } else {
    const holder = el("div"); holder.innerHTML = chartSvg(open && r.reveal ? { ...e.chart, ...r.reveal } : e.chart);
    box.append(el("p", { className: "cap", textContent: open && r.reveal ? "The same data, drawn fairly" : e.caption }), holder);
  }
  return box;
}

function start(type) { if (type !== "mixed" && !isPro()) { needPro("Single-skill practice rounds"); return; } session = { list: buildSession(rounds.rounds, type), i: 0, log: [] }; showRound(); }
function quit() { session = null; $("round").hidden = true; $("lobby").hidden = false; }

function showRound(answered) {
  const { list, i } = session, r = list[i];
  $("lobby").hidden = true; $("round").hidden = false;
  const leave = el("button", { type: "button", textContent: "Leave" }); leave.onclick = quit;
  const heading = el("h2", { textContent: r.prompt, tabIndex: -1 });
  const opts = el("fieldset", { className: "opts" + (answered ? " locked" : "") }, el("legend", { hidden: true, textContent: r.prompt }));
  r.options.forEach((o, n) => {
    const right = answered && n === r.answer, wrong = answered && n === answered.pick && !right;
    const input = el("input", { type: "radio", name: "pick", value: n, checked: !!answered && answered.pick === n, disabled: !!answered });
    const body = typeof o === "string" ? el("span", {}, o) : el("span", {}, o.text, el("span", { className: "doi", textContent: o.doi }));
    if (right || wrong) body.prepend(el("span", { className: "tag", textContent: right ? (r.type === "citation" ? "This is the fake" : "Correct answer") : "Your answer" }));
    opts.append(el("label", { className: "opt" + (typeof o === "string" ? "" : " cite") + (right ? " right" : wrong ? " wrong" : "") }, input, body));
  });
  const parts = [el("div", { className: "meta" }, el("span", { textContent: rounds.types[r.type] + ", round " + (i + 1) + " of " + list.length }), leave), heading, exhibit(r, !!answered), opts];

  if (!answered) {
    const labels = ["Guessing", "Unsure", "Leaning", "Fairly sure", "Certain"];
    const sure = el("fieldset", { className: "sure" }, el("legend", { textContent: "How sure are you?" }), el("div", {}, ...CONFIDENCE.map((c, n) => el("label", {}, el("input", { type: "radio", name: "sure", value: c }), c + "%", el("span", { textContent: labels[n] })))));
    const lock = el("button", { type: "submit", className: "solid", textContent: "Lock in answer", disabled: true });
    const form = el("form", {}, opts, sure, lock);
    const val = (name) => form.querySelector('[name="' + name + '"]:checked')?.value;
    form.onchange = () => { lock.disabled = !(val("pick") && val("sure")); };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!val("pick") || !val("sure")) return;
      const pick = Number(val("pick")), entry = { id: r.id, type: r.type, correct: pick === r.answer, confidence: Number(val("sure")), at: Date.now() };
      mem.history.push(entry); mem.history = mem.history.slice(-1000); session.log.push(entry); keep();
      showRound({ pick, ...entry });
    };
    parts[3] = form;
  } else {
    const streak = scoreHistory(mem.history).streak;
    const line = answered.correct ? (streak > 1 ? "That makes " + streak + " in a row." : "") : answered.confidence >= 80 ? "You were " + answered.confidence + "% sure. Remember this one: confident misses cost the most." : "You were only " + answered.confidence + "% sure, so your doubt was well placed.";
    const next = el("button", { type: "button", className: "solid", textContent: i + 1 < list.length ? "Next round" : "See results" });
    next.onclick = () => { session.i++; session.i < list.length ? showRound() : showResults(); };
    parts.push(el("div", { className: "verdict" + (answered.correct ? "" : " no"), role: "status" }, el("h3", { textContent: answered.correct ? "Correct" : "Not quite" }), line && el("p", { textContent: line }), el("p", { textContent: r.why }), el("p", {}, el("strong", { textContent: "Next time: " }), r.habit)), next);
  }
  $("round").replaceChildren(...parts.filter(Boolean));
  if (answered) $("round").querySelector(".verdict").scrollIntoView({ block: "nearest" }); else { scrollTo(0, 0); heading.focus({ preventScroll: true }); }
}

const gapText = (s) => (Math.abs(s.gap) < 0.08 ? "Your confidence matches your accuracy." : s.gap > 0 ? "You felt " + pct(s.averageConfidence) + " sure and were right " + pct(s.accuracy) + " of the time. Slow down when something feels obvious." : "You were right " + pct(s.accuracy) + " of the time but felt only " + pct(s.averageConfidence) + " sure. Trust your checks more.");
function showResults() {
  const s = scoreHistory(session.log), missed = session.log.filter((h) => !h.correct).map((h) => rounds.rounds.find((r) => r.id === h.id));
  const again = el("button", { type: "button", className: "solid", textContent: "Play again" }); again.onclick = quit;
  const see = el("button", { type: "button", textContent: "See my record" }); see.onclick = () => { quit(); location.hash = "record"; };
  $("round").replaceChildren(...[el("h2", { textContent: "You caught " + session.log.filter((h) => h.correct).length + " of " + s.rounds, tabIndex: -1 }), el("p", { className: "lead", textContent: gapText(s) }),
    missed.length ? el("h3", { textContent: "Habits to practice" }) : null, missed.length ? el("ul", {}, ...missed.map((r) => el("li", { textContent: r.habit }))) : null, el("div", { className: "row" }, again, see)].filter(Boolean));
  scrollTo(0, 0); $("round").querySelector("h2").focus({ preventScroll: true });
}

// ---------- Auditor ----------
const SAMPLES = ["10.1038/nature14539", "Ferrand, L., & Osei, K. (1953). Sleep loss and memory in shift workers. Nature. doi:10.1038/171737a0", "10.1016/S0140-6736(97)11096-0", "Deep learning removes sampling error in clinical trials. doi:10.1038/s41591-019-9999-x", "The spread of true and false news online", "https://www.example.com"];
function resultCard(r) {
  const rec = r.record, names = rec ? rec.authors.slice(0, 3).join(", ") + (rec.authors.length > 3 ? " and others" : "") : "";
  return el("article", { className: "res" }, el("p", { className: "in", textContent: r.input }), el("h3", { textContent: r.headline }), el("p", { textContent: r.detail }),
    rec && el("p", { className: "rec" }, el("b", { textContent: rec.title }), [names, rec.source, rec.year].filter(Boolean).join(". "), rec.doi ? el("span", { className: "doi", textContent: rec.doi }) : null),
    r.link && el("p", { style: "margin-top:10px" }, el("a", { href: r.link, target: "_blank", rel: "noopener noreferrer", textContent: r.kind === "url" ? "Open the archived copy" : "Open the source" })),
    r.checks.length ? el("p", { className: "via", textContent: r.checks.map((c) => c.name + ": " + c.state).join(" · ") }) : null);
}
async function runAudit(e) {
  e.preventDefault();
  if (!isPro()) { needPro("Live Citation Auditor"); return; }
  const lines = [...new Set($("auditText").value.split("\n").map((s) => s.trim()).filter(Boolean))];
  if (!lines.length) { $("auditStatus").textContent = "Paste at least one source first."; $("auditText").focus(); return; }
  const list = lines.slice(0, 10), out = [];
  $("auditGo").disabled = true; $("results").replaceChildren();
  for (const [n, line] of list.entries()) {
    $("auditStatus").textContent = "Checking " + (n + 1) + " of " + list.length + "...";
    const r = await auditSource(line, { known });
    out.push(r);
    const card = resultCard(r); card.dataset.s = r.status; $("results").append(card);
  }
  const bad = out.filter((r) => r.status === "bad").length, care = out.filter((r) => ["caution", "unknown"].includes(r.status)).length;
  $("auditStatus").textContent = "Checked " + out.length + ". " + (bad ? bad + " failed. " : "") + (care ? care + (care === 1 ? " needs" : " need") + " a closer look. " : "") + (!bad && !care ? "No problems found. " : "") + (lines.length > 10 ? "Only the first 10 lines were checked." : "");
  $("auditGo").disabled = false;
}

// ---------- Checklist and record ----------
function showChecklist() {
  $("checklist").replaceChildren(...checklist.items.map((it) => {
    const box = el("input", { type: "checkbox", checked: mem.checks.includes(it.id) });
    box.onchange = () => { mem.checks = box.checked ? [...mem.checks, it.id] : mem.checks.filter((x) => x !== it.id); keep(); checkStatus(); };
    return el("li", {}, el("label", {}, box, el("span", { textContent: it.text })));
  }));
  checkStatus();
}
function checkStatus(extra) {
  const n = checklist.items.filter((i) => mem.checks.includes(i.id)).length, all = checklist.items.length;
  $("checkStatus").textContent = extra || (n === all ? "All " + all + " done. Share it with the source attached." : n + " of " + all + " done.");
}
function showRecord() {
  const s = scoreHistory(mem.history), box = $("stats");
  if (!s.rounds) { box.replaceChildren(el("p", { className: "lead", textContent: "Nothing here yet. Play a few rounds and your accuracy, streaks and calibration will show up." }), el("a", { href: "#train", textContent: "Start training" })); return; }
  const num = (t, v) => el("div", {}, el("dt", { textContent: t }), el("dd", { textContent: v }));
  const W = 360, H = 300, x = (c) => 46 + ((c - 30) / 70) * (W - 60), y = (a) => 16 + (1 - a) * (H - 56);
  let g = "";
  for (const a of [0, 0.5, 1]) g += '<line x1="46" x2="' + (W - 14) + '" y1="' + y(a) + '" y2="' + y(a) + '" stroke="#b9c4c8"/><text x="38" y="' + (y(a) + 5) + '" text-anchor="end">' + a * 100 + "%</text>";
  g += '<line x1="' + x(35) + '" y1="' + y(0.35) + '" x2="' + x(95) + '" y2="' + y(0.95) + '" stroke="#505c62" stroke-dasharray="5 5"/>';
  for (const b of s.buckets) { g += '<text x="' + x(b.confidence) + '" y="' + (H - 20) + '" text-anchor="middle">' + b.confidence + "%</text>"; if (b.rounds) g += '<circle cx="' + x(b.confidence) + '" cy="' + y(b.accuracy) + '" r="' + Math.min(15, 6 + Math.sqrt(b.rounds) * 1.5) + '" fill="#1262c4"/>'; }
  const chart = el("div"); chart.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + s.buckets.filter((b) => b.rounds).map((b) => "When " + b.confidence + "% sure, right " + pct(b.accuracy) + " of the time").join(". ") + '">' + g + '<text x="' + (W + 30) / 2 + '" y="' + (H - 2) + '" text-anchor="middle">How sure you were</text></svg>';
  const clear = el("button", { type: "button", textContent: "Erase my record" });
  clear.onclick = () => { if (clear.dataset.sure) { mem.history = []; keep(); showRecord(); } else { clear.dataset.sure = 1; clear.textContent = "Tap again to erase everything"; } };
  const save = el("button", { type: "button", textContent: "Export JSON" });
  save.onclick = () => { const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify({ summary: s, history: mem.history }, null, 2)], { type: "application/json" })), download: "hunter-record.json" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  box.replaceChildren(el("p", { className: "lead", textContent: gapText(s) }), el("dl", { className: "nums" }, num("Accuracy", pct(s.accuracy)), num("Calibration", s.calibration + "/100"), num("Current streak", s.streak), num("Best streak", s.bestStreak)),
    el("div", { className: "two" }, el("div", {}, el("h3", { textContent: "Were you as right as you felt?" }), chart, el("p", { className: "fine", style: "margin-top:4px", textContent: "Dots on the dashed line mean perfect calibration. Below the line means overconfident." })),
      el("div", {}, el("h3", { textContent: "By skill" }), el("table", {}, el("tbody", {}, ...Object.entries(rounds.types).map(([k, t]) => el("tr", {}, el("th", { scope: "row", textContent: t }), el("td", { textContent: s.byType[k] ? pct(s.byType[k].accuracy) + " of " + s.byType[k].rounds : "Not tried" }))))))), el("div", { className: "row" }, save, clear));
}

function route() {
  const id = ["train", "audit", "share", "record"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "train";
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== id;
  for (const a of document.querySelectorAll("nav a")) a.hash === "#" + id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  if (id === "record") showRecord();
  scrollTo(0, 0);
}

async function init() {
  const load = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  try { [rounds, checklist] = await Promise.all([load("data/rounds.json"), load("data/checklist.json")]); }
  catch { document.querySelector("main").replaceChildren(el("p", { textContent: "The app data did not load. Open this page from a web server (npm start) and reload." })); return; }
  load("data/known-sources.json").then((k) => { known = k.sources; }).catch(() => {});
  if (window.ClayFolksPro && window.ClayFolksProConfig) {
    const cfg = window.ClayFolksProConfig;
    pro = window.ClayFolksPro.init({
      app: cfg.slug, buyBundleUrl: cfg.buyBundleUrl, buyAllUrl: cfg.buyAllUrl,
      mount: "header", freeLabel: "Free Mode",
      onChange: () => { applyProGating(); route(); },
    });
  }
  $("typeList").append(...Object.entries(rounds.types).map(([k, t]) => { const n = rounds.rounds.filter((r) => r.type === k).length; const b = el("button", { type: "button" }, t, el("span", { textContent: n + " rounds" })); b.onclick = () => start(k); return b; }));
  $("startMixed").onclick = () => start("mixed");
  $("auditForm").onsubmit = runAudit;
  $("auditSample").onclick = () => { $("auditText").value = SAMPLES.join("\n"); $("auditText").focus(); };
  $("clearList").onclick = () => { mem.checks = []; keep(); showChecklist(); };
  $("copyList").onclick = async () => { try { await navigator.clipboard.writeText(checklist.items.map((i) => "[" + (mem.checks.includes(i.id) ? "x" : " ") + "] " + i.text).join("\n")); checkStatus("Checklist copied."); } catch { checkStatus("Your browser blocked copying."); } };
  showChecklist();
  addEventListener("hashchange", route);
  applyProGating();
  route();
}
init();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
