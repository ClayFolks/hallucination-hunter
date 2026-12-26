// Made by Farbod Yekta.
// Hallucination Hunter - AI Output Verification & Fact-Check Workbench UI.
import { SIGNATURES, CHECKS, VERDICTS, extractClaims, confidenceScore, confidenceLabel, auditSummary, reportCSV, reportJSON, reportMarkdown, downloadName } from "./verify-core.js";
import { DOMAIN_AUDITS, FREE_DOMAIN_COUNT } from "./audits-data.js";

const STORE = "hallucination-hunter.workbench.v2";
const FREE_HISTORY = 3;
const FREE_CLAIMS = 8;
const VIEWS = ["workbench", "signatures", "history", "reports"];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sigById = new Map(SIGNATURES.map((s) => [s.id, s]));
const VERDICT_LABEL = { unverified: "Unverified", supported: "Supported", "partially-supported": "Partially supported", unsupported: "Unsupported", false: "False", "not-checkable": "Not checkable" };

let pro = null;
const isPro = () => !!(pro && pro.isUnlocked());
function needPro(feature) { if (isPro()) return false; if (pro) pro.requirePro(feature); return true; }

function load() { try { const v = JSON.parse(localStorage.getItem(STORE) || "null"); if (v && Array.isArray(v.history)) return v; } catch {} return { history: [] }; }
const db = load();
function persist() { try { localStorage.setItem(STORE, JSON.stringify(db)); } catch { toast("Browser storage is unavailable; changes will not be saved."); } }

function uid() { return "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function blankAudit() { const now = new Date().toISOString(); return { id: uid(), title: "", domain: "General", text: "", notes: "", claims: [], createdAt: now, updatedAt: now, saved: false }; }
let current = blankAudit();
let selected = null;

let toastTimer;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600); }
function status(msg) { $("statusText").textContent = msg; }

let view = "workbench";
function showView(v) {
  if (!VIEWS.includes(v)) v = "workbench";
  view = v;
  for (const x of VIEWS) $("view-" + x).hidden = x !== v;
  document.querySelectorAll(".views [data-view]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === v)));
  if (v === "history") renderHistory();
  if (v === "reports") renderReport();
  if (location.hash.slice(1) !== v) history.replaceState(null, "", "#" + v);
}
document.querySelectorAll(".views [data-view]").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));

function applyTheme(t) { document.documentElement.dataset.theme = t; $("themeBtn").textContent = t === "dark" ? "Light" : "Dark"; try { localStorage.setItem("hallucination-hunter.theme", t); } catch {} }
applyTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
$("themeBtn").onclick = () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");

/* ---------- form ---------- */
function fillForm() {
  $("auditTitle").value = current.title;
  $("auditDomain").value = current.domain || "General";
  $("auditText").value = current.text;
  $("auditNotes").value = current.notes || "";
  renderAll();
}
function readForm() {
  current.title = $("auditTitle").value.trim();
  current.domain = $("auditDomain").value;
  current.text = $("auditText").value;
  current.notes = $("auditNotes").value;
}
function renderDomainPicker() {
  $("domainPicker").innerHTML = '<option value="">Load a domain audit…</option>' + DOMAIN_AUDITS.map((d, i) => '<option value="' + d.id + '">' + esc(d.domain) + (!isPro() && i >= FREE_DOMAIN_COUNT ? " (Pro)" : "") + "</option>").join("");
}
$("domainPicker").onchange = (e) => {
  const i = DOMAIN_AUDITS.findIndex((d) => d.id === e.target.value);
  e.target.value = "";
  if (i < 0) return;
  if (!isPro() && i >= FREE_DOMAIN_COUNT) { needPro(DOMAIN_AUDITS[i].domain + " domain audit"); return; }
  const d = DOMAIN_AUDITS[i];
  current = blankAudit();
  Object.assign(current, { title: d.title, domain: d.domain, text: d.text });
  fillForm(); extract();
};
$("newAuditBtn").onclick = () => { current = blankAudit(); selected = null; fillForm(); status("New audit"); };

function extract() {
  readForm();
  if (!current.text.trim()) { toast("Paste AI-generated text first."); $("auditText").focus(); return; }
  const previous = new Map((current.claims || []).map((c) => [c.text, c]));
  current.claims = extractClaims(current.text).map((c) => { const p = previous.get(c.text); return p ? { ...c, checks: p.checks, sources: p.sources, verdict: p.verdict, reviewerConfidence: p.reviewerConfidence, notes: p.notes } : c; });
  selected = current.claims.length ? 0 : null;
  renderAll();
  status("Extracted " + current.claims.length + " claims");
}
$("extractBtn").onclick = extract;

function saveAudit() {
  readForm();
  if (!current.claims.length) { if (current.text.trim()) extract(); else { toast("Nothing to save yet."); return; } }
  const idx = db.history.findIndex((a) => a.id === current.id);
  if (idx < 0 && !isPro() && db.history.length >= FREE_HISTORY) { needPro("More than " + FREE_HISTORY + " saved audits"); return; }
  current.saved = true;
  current.updatedAt = new Date().toISOString();
  const copy = JSON.parse(JSON.stringify(current));
  if (idx >= 0) db.history[idx] = copy; else db.history.unshift(copy);
  persist();
  toast("Audit saved to history"); status("Saved audit: " + (current.title || "Untitled audit"));
}
$("saveAuditBtn").onclick = saveAudit;

/* ---------- rendering ---------- */
function verdictBadge(v) {
  const cls = v === "supported" ? "ok" : v === "false" || v === "unsupported" ? "bad" : v === "partially-supported" ? "warn" : "";
  return '<span class="badge ' + cls + '">' + esc(VERDICT_LABEL[v] || v) + "</span>";
}
function confBadge(c) {
  const s = confidenceScore(c);
  const cls = s >= 75 ? "ok" : s >= 50 ? "info" : s >= 25 ? "warn" : "bad";
  return '<span class="badge ' + cls + '">' + s + "</span>";
}
function visibleClaims() {
  const only = $("onlyFlagged").checked;
  return current.claims.map((c, i) => ({ c, i })).filter(({ c }) => !only || (c.flags || []).length);
}
function renderAll() {
  const words = current.text.trim() ? current.text.trim().split(/\s+/).length : 0;
  $("textStats").textContent = words + " words";
  const sum = auditSummary(current);
  $("kpiClaims").textContent = String(sum.claims);
  $("kpiReviewed").textContent = sum.reviewed + " reviewed";
  $("kpiFlagged").textContent = String(sum.flagged);
  $("kpiFlagged").className = "v" + (sum.flagged ? " warn" : "");
  $("kpiConf").textContent = sum.avgConfidence == null ? "—" : String(sum.avgConfidence);
  $("kpiBad").textContent = String((sum.verdicts.unsupported || 0) + (sum.verdicts.false || 0));
  $("kpiProgress").textContent = sum.progress + "%";
  $("kpiSourced").textContent = sum.sourced + " with sources";
  renderTable();
  renderDetail();
}
function renderTable() {
  const rows = visibleClaims();
  let html = '<thead><tr><th>#</th><th>Claim</th><th>Type</th><th>Signatures</th><th>Verdict</th><th class="num">Confidence</th></tr></thead><tbody>';
  if (!current.claims.length) html += '<tr><td colspan="6" class="empty">Extract claims from pasted text or load a domain audit.</td></tr>';
  for (const { c, i } of rows) {
    const locked = !isPro() && i >= FREE_CLAIMS;
    html += '<tr class="clickable' + (selected === i ? " selected" : "") + '" data-i="' + i + '"><td class="muted num">' + (i + 1) + "</td><td>" + esc(c.text) + (locked ? ' <span class="pro-tag">PRO</span>' : "") + "</td><td>" + esc(c.type) + "</td><td>" +
      ((c.flags || []).map((f) => '<span class="badge warn" title="' + esc(f.reason) + '">' + esc(sigById.get(f.id).name) + "</span>").join(" ") || '<span class="muted">—</span>') +
      "</td><td>" + verdictBadge(c.verdict) + '</td><td class="num">' + confBadge(c) + "</td></tr>";
  }
  if (!isPro() && current.claims.length > FREE_CLAIMS) html += '<tr><td></td><td colspan="5" class="muted small-text">Free tier: verification of the first ' + FREE_CLAIMS + " claims. Pro verifies every claim.</td></tr>";
  $("claimsTable").innerHTML = html + "</tbody>";
}
$("claimsTable").addEventListener("click", (e) => {
  const tr = e.target.closest("tr[data-i]");
  if (!tr) return;
  const i = Number(tr.dataset.i);
  if (!isPro() && i >= FREE_CLAIMS) { needPro("Verification of all extracted claims"); return; }
  selected = i; renderTable(); renderDetail();
  if (window.innerWidth <= 980) $("claimDetail").scrollIntoView({ behavior: "smooth", block: "start" });
});
$("onlyFlagged").onchange = renderTable;

const CHECK_OPTS = [["", "Not checked"], ["pass", "Pass"], ["unclear", "Unclear"], ["fail", "Fail"]];
function renderDetail() {
  const box = $("claimDetail");
  if (selected == null || !current.claims[selected]) { box.innerHTML = '<header><h3>Claim verification</h3></header><div class="card-body"><div class="empty">Select a claim to run its verification checklist.</div></div>'; return; }
  const c = current.claims[selected];
  const conf = confidenceScore(c);
  let html = '<header><h3>Claim ' + (selected + 1) + ' verification</h3>' + verdictBadge(c.verdict) + "</header><div class=\"card-body stack\" style=\"gap:10px\">";
  html += '<div class="note">' + esc(c.text) + '</div><div class="muted small-text">Type: ' + esc(c.type) + "</div>";
  html += "<div><h3>Signature analysis</h3>" + ((c.flags || []).length ? '<ul style="margin:6px 0 0;padding-left:18px">' + c.flags.map((f) => "<li><strong>" + esc(sigById.get(f.id).name) + ":</strong> " + esc(f.reason) + "</li>").join("") + "</ul>" : '<p class="muted small-text" style="margin-top:4px">No hallucination signatures detected. Absence of signatures does not confirm accuracy.</p>') + "</div>";
  html += '<div><h3>Verification checklist</h3><div class="stack" style="gap:4px;margin-top:6px">' + CHECKS.map((k) => '<label class="inline" style="justify-content:space-between;color:var(--text)"><span>' + esc(k.text) + '</span><select data-check="' + k.id + '">' + CHECK_OPTS.map(([v, l]) => '<option value="' + v + '"' + (((c.checks || {})[k.id] || "") === v ? " selected" : "") + ">" + l + "</option>").join("") + "</select></label>").join("") + "</div></div>";
  html += '<div><h3>Sources</h3><ul class="list" style="margin-top:4px">' + ((c.sources || []).map((s, si) => '<li style="display:flex;justify-content:space-between;gap:8px;padding:4px 0"><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title || s.url) + '</a><button type="button" class="small" data-rmsrc="' + si + '">Remove</button></li>').join("") || '<li class="muted small-text" style="padding:4px 0">No sources attached.</li>') + "</ul>" +
    '<div class="tools" style="margin-top:6px"><input type="url" id="srcUrl" placeholder="https://source.example/…" style="flex:1;min-width:140px"><input type="text" id="srcTitle" placeholder="Source title" style="flex:1;min-width:100px"><button type="button" class="small" id="addSrcBtn">Attach</button></div></div>';
  html += '<div class="form-grid"><label class="field">Verdict<select id="verdictSel">' + VERDICTS.map((v) => '<option value="' + v + '"' + (c.verdict === v ? " selected" : "") + ">" + VERDICT_LABEL[v] + "</option>").join("") + "</select></label>" +
    '<label class="field">Reviewer confidence (0–100)' + (isPro() ? "" : ' <span class="pro-tag">PRO</span>') + '<input type="number" id="revConf" min="0" max="100" value="' + (c.reviewerConfidence ?? "") + '"' + (isPro() ? "" : " disabled") + "></label></div>";
  html += '<label class="field">Claim notes<textarea id="claimNotes" rows="2">' + esc(c.notes || "") + "</textarea></label>";
  html += '<div class="kpis"><div class="kpi"><div class="k">Confidence score</div><div class="v">' + conf + '</div><div class="s">' + confidenceLabel(conf) + " confidence</div></div></div>";
  html += "</div>";
  box.innerHTML = html;
}
$("claimDetail").addEventListener("change", (e) => {
  if (selected == null) return;
  const c = current.claims[selected];
  const t = e.target;
  if (t.dataset && t.dataset.check) { c.checks = c.checks || {}; if (t.value) c.checks[t.dataset.check] = t.value; else delete c.checks[t.dataset.check]; }
  else if (t.id === "verdictSel") c.verdict = t.value;
  else if (t.id === "revConf") c.reviewerConfidence = t.value === "" ? null : Math.max(0, Math.min(100, Number(t.value)));
  else if (t.id === "claimNotes") c.notes = t.value;
  else return;
  renderAll();
});
$("claimDetail").addEventListener("click", (e) => {
  if (selected == null) return;
  const c = current.claims[selected];
  if (e.target.id === "addSrcBtn") {
    if (!isPro() && (c.sources || []).length >= 1) { needPro("Multiple sources per claim"); return; }
    const url = $("srcUrl").value.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) { toast("Enter a source URL starting with http:// or https://"); return; }
    c.sources = c.sources || [];
    c.sources.push({ url, title: $("srcTitle").value.trim() });
    renderAll();
  }
  const rm = e.target.closest("[data-rmsrc]");
  if (rm) { c.sources.splice(Number(rm.dataset.rmsrc), 1); renderAll(); }
});

/* ---------- signatures ---------- */
const SIG_GUIDE = {
  "fabricated-citation": ["Look up the DOI in a DOI resolver and search the title in library catalogs.", "Check that the authors, year, journal and pages belong together.", "Be wary of citations with future years or missing details."],
  "suspicious-precision": ["Ask for the original dataset or filing behind the figure.", "Check whether the precision is plausible for the measurement.", "Compare with official statistics or audited reports."],
  "temporal-drift": ["Check dates against the current date and the source's publication date.", "Verify version numbers against official release notes.", "Look for internal contradictions between dates in the text."],
  "entity-conflation": ["Verify each attribution separately against authoritative biographies or records.", "Check renames, mergers and aliases with official sources.", "Confirm roles, titles and affiliations at the relevant date."],
  "ungrounded-superlative": ["Ask what comparison set and metric the superlative relies on.", "Look for rankings from independent sources.", "Treat unsourced superlatives as marketing language until verified."],
  "unsourced-authority": ["Identify the specific study, expert or organization.", "Check whether the cited authority actually supports the statement.", "Prefer primary sources over summaries."],
};
function renderSignatures() {
  $("signatureGrid").innerHTML = SIGNATURES.map((s) => '<section class="card"><header><h3>' + esc(s.name) + '</h3><span class="badge warn">' + esc(s.id) + '</span></header><div class="card-body"><p>' + esc(s.description) + '</p><h3 style="margin-top:10px">Verification steps</h3><ol style="margin:6px 0 0;padding-left:18px">' + SIG_GUIDE[s.id].map((x) => "<li>" + esc(x) + "</li>").join("") + "</ol></div></section>").join("");
}

/* ---------- history ---------- */
function renderHistory() {
  const h = db.history;
  const totalClaims = h.reduce((n, a) => n + (a.claims || []).length, 0);
  const flagged = h.reduce((n, a) => n + auditSummary(a).flagged, 0);
  $("historyKpis").innerHTML = '<div class="kpi"><div class="k">Saved audits</div><div class="v">' + h.length + '</div><div class="s">' + (isPro() ? "Unlimited with Pro" : "Free tier keeps up to " + FREE_HISTORY) + '</div></div><div class="kpi"><div class="k">Claims verified</div><div class="v">' + totalClaims + '</div></div><div class="kpi"><div class="k">Flagged claims</div><div class="v">' + flagged + "</div></div>";
  let html = '<thead><tr><th>Audit</th><th>Domain</th><th>Updated</th><th class="num">Claims</th><th class="num">Flagged</th><th class="num">Reviewed</th><th class="num">Avg confidence</th><th></th></tr></thead><tbody>';
  if (!h.length) html += '<tr><td colspan="8" class="empty">No saved audits yet.</td></tr>';
  for (const a of h) {
    const s = auditSummary(a);
    html += '<tr><td>' + esc(a.title || "Untitled audit") + "</td><td>" + esc(a.domain) + "</td><td>" + esc((a.updatedAt || "").slice(0, 10)) + '</td><td class="num">' + s.claims + '</td><td class="num">' + s.flagged + '</td><td class="num">' + s.reviewed + '</td><td class="num">' + (s.avgConfidence ?? "—") + '</td><td style="white-space:nowrap"><button type="button" class="small" data-open="' + a.id + '">Open</button> <button type="button" class="small danger" data-del="' + a.id + '">Delete</button></td></tr>';
  }
  $("historyTable").innerHTML = html + "</tbody>";
}
$("historyTable").addEventListener("click", (e) => {
  const o = e.target.closest("[data-open]"), d = e.target.closest("[data-del]");
  if (o) { const a = db.history.find((x) => x.id === o.dataset.open); if (a) { current = JSON.parse(JSON.stringify(a)); selected = current.claims.length ? 0 : null; fillForm(); showView("workbench"); status("Opened audit: " + (a.title || "Untitled audit")); } }
  if (d) { db.history = db.history.filter((x) => x.id !== d.dataset.del); persist(); renderHistory(); }
});
$("clearHistoryBtn").onclick = () => { db.history = []; persist(); renderHistory(); };

/* ---------- reports ---------- */
function mdToHtml(md) {
  const lines = md.split("\n");
  let out = "", inList = false, inTable = false;
  for (const line of lines) {
    if (/^\|/.test(line)) {
      if (/^\|\s*-/.test(line)) continue;
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (!inTable) { out += '<div class="table-wrap"><table class="grid"><thead><tr>' + cells.map((c) => "<th>" + esc(c) + "</th>").join("") + "</tr></thead><tbody>"; inTable = true; }
      else out += "<tr>" + cells.map((c) => "<td>" + esc(c) + "</td>").join("") + "</tr>";
      continue;
    }
    if (inTable) { out += "</tbody></table></div>"; inTable = false; }
    if (/^- /.test(line)) { if (!inList) { out += "<ul>"; inList = true; } out += "<li>" + esc(line.slice(2)) + "</li>"; continue; }
    if (inList) { out += "</ul>"; inList = false; }
    if (/^### /.test(line)) out += "<h4 style='margin-top:10px'>" + esc(line.slice(4)) + "</h4>";
    else if (/^## /.test(line)) out += "<h3 style='margin-top:14px;font-size:14px'>" + esc(line.slice(3)) + "</h3>";
    else if (/^# /.test(line)) out += "<h2 style='font-size:18px'>" + esc(line.slice(2)) + "</h2>";
    else if (/^> /.test(line)) out += '<div class="note" style="margin-top:4px">' + esc(line.slice(2)) + "</div>";
    else if (/^---$/.test(line)) out += "<hr style='border:0;border-top:1px solid var(--line);margin:12px 0'>";
    else if (line.trim()) out += "<p style='margin-top:4px'>" + esc(line) + "</p>";
  }
  if (inList) out += "</ul>";
  if (inTable) out += "</tbody></table></div>";
  return out;
}
function renderReport() {
  readForm();
  document.querySelectorAll("[data-pro-tag]").forEach((t) => { t.hidden = isPro(); });
  if (!current.claims.length) { $("reportPreview").innerHTML = '<div class="empty">Extract claims in the verification workbench to preview the report.</div>'; return; }
  $("reportPreview").innerHTML = mdToHtml(reportMarkdown(current));
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function hasClaims() { readForm(); if (!current.claims.length) { toast("Extract claims first."); return false; } return true; }
$("exportMdBtn").onclick = () => { if (!hasClaims()) return; download(downloadName(current.title, "md"), reportMarkdown(current), "text/markdown"); status("Exported Markdown report"); };
$("exportCsvBtn").onclick = () => { if (needPro("CSV export")) return; if (!hasClaims()) return; download(downloadName(current.title, "csv"), reportCSV(current), "text/csv"); status("Exported CSV report"); };
$("exportJsonBtn").onclick = () => { if (needPro("JSON export")) return; if (!hasClaims()) return; download(downloadName(current.title, "json"), reportJSON(current), "application/json"); status("Exported JSON report"); };
function printReport() { if (needPro("Printable PDF report")) return; if (!hasClaims()) return; showView("reports"); renderReport(); setTimeout(() => window.print(), 150); }
$("printBtn").onclick = printReport;

/* ---------- shortcuts ---------- */
$("helpBtn").onclick = () => $("helpModal").showModal();
$("helpModal").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) $("helpModal").close(); });
document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  const typing = /input|textarea|select/i.test(document.activeElement.tagName);
  if (mod && e.key === "Enter") { e.preventDefault(); showView("workbench"); extract(); }
  else if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); saveAudit(); }
  else if (mod && e.key.toLowerCase() === "p") { e.preventDefault(); printReport(); }
  else if (e.altKey && /^[1-4]$/.test(e.key)) { e.preventDefault(); showView(VIEWS[Number(e.key) - 1]); }
  else if (!typing && (e.key === "j" || e.key === "k") && current.claims.length) {
    const max = isPro() ? current.claims.length - 1 : Math.min(FREE_CLAIMS, current.claims.length) - 1;
    selected = Math.max(0, Math.min(max, (selected ?? 0) + (e.key === "j" ? 1 : -1)));
    renderTable(); renderDetail();
  } else if (e.key === "?" && !typing) $("helpModal").showModal();
});

/* ---------- pro ---------- */
function refreshPro() { renderDomainPicker(); renderAll(); if (view === "history") renderHistory(); if (view === "reports") renderReport(); }
if (window.ClayFolksPro && window.ClayFolksProConfig) {
  const cfg = window.ClayFolksProConfig;
  pro = window.ClayFolksPro.init({
    app: cfg.slug, buyAppUrl: cfg.buyAppUrl, buyBundleUrl: cfg.buyBundleUrl, buyAllUrl: cfg.buyAllUrl,
    mount: "#pro-slot", freeLabel: "Free Tier · verification basics",
    onChange: refreshPro,
  });
}

renderDomainPicker();
renderSignatures();
// Start with the legal domain audit so the workbench shows a complete example.
current = blankAudit();
Object.assign(current, { title: DOMAIN_AUDITS[0].title, domain: DOMAIN_AUDITS[0].domain, text: DOMAIN_AUDITS[0].text });
current.claims = extractClaims(current.text);
selected = 0;
fillForm();
showView(VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "workbench");
status("Ready · " + DOMAIN_AUDITS.length + " domain audits · " + SIGNATURES.length + " signature types");

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
