// Made by Farbod Yekta.
// Hallucination Hunter - AI Output Verification & Fact-Check Workbench: claim extraction, hallucination signatures,
// verification checklists, confidence scoring and report export. Pure logic, usable in the browser, Node.js and React Native.

export const SIGNATURES = [
  { id: 'fabricated-citation', name: 'Fabricated or unverifiable citation', description: 'Citations, DOIs, case names or sources that cannot be matched to a real publication, or that mix real authors with invented titles.' },
  { id: 'suspicious-precision', name: 'Suspicious precision', description: 'Very precise figures, percentages or counts given without a source, which can signal invented statistics.' },
  { id: 'temporal-drift', name: 'Temporal drift', description: 'Dates, versions or events that conflict with each other, refer to the future as past, or place facts in the wrong period.' },
  { id: 'entity-conflation', name: 'Entity conflation', description: 'Attributes of one person, organization, product or place attributed to another.' },
  { id: 'ungrounded-superlative', name: 'Ungrounded superlative', description: 'Claims such as "the first", "the largest" or "the only" made without a source or comparison.' },
  { id: 'unsourced-authority', name: 'Unsourced appeal to authority', description: 'Statements attributed to studies, experts or organizations without a traceable reference.' },
];

export const CHECKS = [
  { id: 'source', text: 'A primary or authoritative source is identified.' },
  { id: 'supports', text: 'The source directly supports the claim as stated.' },
  { id: 'numbers', text: 'Figures, units and dates match the source.' },
  { id: 'entity', text: 'People, organizations and products are correctly identified.' },
  { id: 'current', text: 'The information is current for the relevant date.' },
  { id: 'independent', text: 'A second independent source corroborates the claim.' },
];

export const VERDICTS = ['unverified', 'supported', 'partially-supported', 'unsupported', 'false', 'not-checkable'];

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';

export function splitSentences(text) {
  const clean = String(text || '').replace(/\r/g, '');
  const lines = clean.split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  const out = [];
  for (const line of lines) {
    const parts = line.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(\[])/).reduce((acc, part) => {
      const prev = acc[acc.length - 1];
      if (prev !== undefined && /\b(?:v|vs|al|No|Nos|Sec|Art|Mr|Mrs|Ms|Dr|St|Inc|Corp|Ltd|Jr|Sr|U\.S|e\.g|i\.e)\.$/i.test(prev)) acc[acc.length - 1] = prev + ' ' + part;
      else acc.push(part);
      return acc;
    }, []);
    for (const p of parts) {
      const s = p.trim();
      if (s.length > 2) out.push(s);
    }
  }
  return out;
}

function isClaimLike(s) {
  if (s.length < 20) return false;
  if (/\?$/.test(s)) return false;
  if (/^(here|sure|certainly|of course|let me|i can|feel free|note that this is general)/i.test(s) && !/\d/.test(s)) return false;
  return /\d/.test(s) || /\b(is|are|was|were|has|have|had|will|can|became|founded|published|reported|according|shows?|found|requires?|returns?|supports?|located|holds?)\b/i.test(s);
}

export function classifyClaim(s) {
  if (/\bv\.?\s+[A-Z]|\bU\.S\.C\.|\bF\.\s?(?:2d|3d|4th)\b|\bcourt\b|\bstatute\b|\bsection\s+\d+|\bheld\b/i.test(s)) return 'Legal';
  if (/\$|\brevenue\b|\bnet income\b|\bEPS\b|\bearnings\b|\bfiscal\b|\bquarter\b|\b10-[KQ]\b|\bmargin\b|\bshares\b/i.test(s)) return 'Financial';
  if (/\bpatients?\b|\bdose|\bmg\b|\bclinical\b|\btreatment\b|\bsymptoms?\b|\btrial\b|\bdrug\b|\btherapy\b|\bdiagnos/i.test(s)) return 'Medical';
  if (/\bAPI\b|\bendpoint|\bHTTP\b|\bparameter|\bfunction\b|\bversion\b|\bdeprecated\b|\bSDK\b|\breturns?\b.*\b(JSON|status|code)|\brequest\b/i.test(s)) return 'Technical';
  if (new RegExp('\\b(1[0-9]{3}|20[0-9]{2})\\b').test(s) || new RegExp('\\b(' + MONTHS + ')\\b').test(s)) return 'Historical / dated';
  if (/\d/.test(s)) return 'Statistical';
  return 'General';
}

/** Detect hallucination signatures in one sentence. Returns [{id, reason}]. */
export function detectSignatures(s, opts = {}) {
  const currentYear = opts.currentYear || new Date().getFullYear();
  const flags = [];
  const add = (id, reason) => { if (!flags.some((f) => f.id === id)) flags.push({ id, reason }); };
  const hasCitation = /\((?:[^()]*\b(?:1[6-9]\d{2}|20\d{2})[a-z]?\b[^()]*)\)|\bet al\.|\bdoi:|\bdoi\.org|\[[0-9]+\]|\bv\.\s+[A-Z]/i.test(s);

  // fabricated citation
  if (/\bdoi:\s*10\.\d{4,9}\/[^\s]+/i.test(s) && /\b(xxxx|0000|1234\/fake|example)\b/i.test(s)) add('fabricated-citation', 'DOI looks like a placeholder.');
  const citeYear = s.match(/\((?:[^()]*?)(\d{4})[a-z]?\)/);
  if (citeYear && Number(citeYear[1]) > currentYear) add('fabricated-citation', 'Citation year ' + citeYear[1] + ' is in the future.');
  if (/\b(Journal|Proceedings|Review|Annals|Quarterly) of [A-Z][a-z]+ [A-Z][a-z]+/.test(s) && !/\bdoi\b/i.test(s) && /\b(International|Global|Advanced|Modern)\b/.test(s)) add('fabricated-citation', 'Journal title contains generic descriptors often seen in invented citations; verify it exists.');
  if (/\bet al\./.test(s) && !/\b(1[6-9]\d{2}|20\d{2})\b/.test(s)) add('fabricated-citation', 'Citation with "et al." has no year.');
  if (/\b[A-Z][a-z]+ v\. [A-Z][a-z]+/.test(s) && !/\b\d+\s+(U\.S\.|F\.\s?(2d|3d|4th)|S\.\s?Ct\.)\s+\d+/.test(s)) add('fabricated-citation', 'Case name without a reporter citation; verify the case and holding.');

  // suspicious precision
  const traceable = /\bdoi:|\bdoi\.org|https?:\/\//i.test(s);
  const precise = s.match(/\b\d{1,3}\.\d{2,}\s?%|\b\d+\.\d{3,}\b/);
  if (precise && !traceable) add('suspicious-precision', 'Precise figure "' + precise[0].trim() + '" given without a source.');
  const bigExact = s.match(/\b\d{1,3}(?:,\d{3}){1,}\b/);
  if (bigExact && !/,000\b/.test(bigExact[0]) && !traceable && !/\b(1[6-9]\d{2}|20\d{2})\b/.test(bigExact[0])) add('suspicious-precision', 'Exact large number "' + bigExact[0] + '" given without a source.');

  // temporal drift
  const years = [...s.matchAll(/\b(1[0-9]{3}|20[0-9]{2})\b/g)].map((m) => Number(m[1]));
  const futurePast = years.filter((y) => y > currentYear);
  if (futurePast.length && /\b(was|were|has been|had|reported|announced|published|launched|released|completed|confirmed|approved|filed|ended)\b/i.test(s)) add('temporal-drift', 'Past-tense statement refers to future year ' + futurePast[0] + '.');
  if (/\b(as of|in)\s+(20\d{2})\b/i.test(s) && futurePast.length && /\b(current|currently|today|now)\b/i.test(s)) add('temporal-drift', 'Describes a future year as current.');
  const versionYear = s.match(/\bversion\s+(\d+(?:\.\d+)*)\b/i);
  if (versionYear && futurePast.length) add('temporal-drift', 'Version reference combined with a future year.');
  const range = s.match(/\b(?:since|from|between)\s+(1[0-9]{3}|20\d{2})\b.*?\b(?:until|to|and)\s+(1[0-9]{3}|20\d{2})\b/i);
  if (range && Number(range[2]) < Number(range[1])) add('temporal-drift', 'End year ' + range[2] + ' is earlier than start year ' + range[1] + '.');

  // entity conflation
  if (/\b(also known as|formerly known as|later renamed|which later became)\b/i.test(s)) add('entity-conflation', 'Equates two names; verify they refer to the same entity.');
  if (/\b(founder|ceo|author|inventor|creator) of\b/i.test(s) && /\b(and|,)\b/.test(s) && /\bwho (also|later)\b/i.test(s)) add('entity-conflation', 'Links a person to multiple roles or organizations; verify each attribution.');

  // ungrounded superlatives
  const sup = s.match(/\b(the (?:first|largest|biggest|smallest|oldest|newest|fastest|best|only|most \w+|least \w+|leading|highest|lowest)|world'?s (?:first|largest|best)|unprecedented|revolutionary)\b/i);
  if (sup && !hasCitation) add('ungrounded-superlative', 'Superlative "' + sup[0] + '" without a source or comparison.');

  // unsourced authority
  if (/\b(studies show|research shows|scientists say|experts (?:say|agree)|it is widely (?:known|accepted)|according to experts)\b/i.test(s) && !/\((?:[^()]*\b(?:1[6-9]\d{2}|20\d{2})\b)/.test(s)) add('unsourced-authority', 'Appeal to unnamed studies or experts.');

  return flags;
}

/** Extract atomic claims from AI-generated text. */
export function extractClaims(text, opts = {}) {
  const sentences = splitSentences(text);
  const claims = [];
  sentences.forEach((s) => {
    if (!isClaimLike(s)) return;
    claims.push({
      id: 'c' + (claims.length + 1),
      text: s,
      type: classifyClaim(s),
      flags: detectSignatures(s, opts),
      checks: {},
      sources: [],
      verdict: 'unverified',
      reviewerConfidence: null,
      notes: '',
    });
  });
  return claims;
}

/**
 * Confidence score 0-100 for a claim.
 * Starts from 50, adds for passed checks and sources, subtracts for failed checks and signatures, then blends reviewer confidence if given.
 */
export function confidenceScore(claim) {
  let score = 50;
  const checks = claim.checks || {};
  for (const c of CHECKS) {
    const v = checks[c.id];
    if (v === 'pass') score += 8;
    else if (v === 'fail') score -= 14;
    else if (v === 'unclear') score -= 3;
  }
  const srcs = (claim.sources || []).filter((x) => x && x.url);
  score += Math.min(2, srcs.length) * 4;
  for (const f of claim.flags || []) score -= f.id === 'fabricated-citation' ? 12 : 7;
  if (claim.verdict === 'supported') score += 10;
  if (claim.verdict === 'false') score = Math.min(score, 10);
  if (claim.verdict === 'unsupported') score -= 15;
  score = Math.max(0, Math.min(100, Math.round(score)));
  if (claim.reviewerConfidence != null && claim.reviewerConfidence !== '' && Number.isFinite(Number(claim.reviewerConfidence))) {
    score = Math.round(score * 0.6 + Number(claim.reviewerConfidence) * 0.4);
  }
  return Math.max(0, Math.min(100, score));
}

export function confidenceLabel(score) {
  if (score >= 75) return 'High';
  if (score >= 50) return 'Moderate';
  if (score >= 25) return 'Low';
  return 'Very low';
}

export function auditSummary(audit) {
  const claims = audit.claims || [];
  const verdicts = {};
  for (const v of VERDICTS) verdicts[v] = 0;
  const signatures = {};
  let flagged = 0, confSum = 0, sourced = 0;
  for (const c of claims) {
    verdicts[c.verdict] = (verdicts[c.verdict] || 0) + 1;
    if ((c.flags || []).length) flagged++;
    for (const f of c.flags || []) signatures[f.id] = (signatures[f.id] || 0) + 1;
    confSum += confidenceScore(c);
    if ((c.sources || []).some((s) => s && s.url)) sourced++;
  }
  const reviewed = claims.filter((c) => c.verdict !== 'unverified').length;
  return {
    claims: claims.length,
    flagged,
    reviewed,
    sourced,
    avgConfidence: claims.length ? Math.round(confSum / claims.length) : null,
    verdicts,
    signatures,
    progress: claims.length ? Math.round((reviewed / claims.length) * 100) : 0,
  };
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function reportCSV(audit) {
  const rows = [['claim_id', 'claim', 'type', 'signatures', 'verdict', 'confidence', 'sources', 'notes']];
  for (const c of audit.claims || []) {
    rows.push([c.id, c.text, c.type, (c.flags || []).map((f) => f.id).join('; '), c.verdict, confidenceScore(c), (c.sources || []).map((s) => s.url).join(' '), c.notes || '']);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}

export function reportJSON(audit) {
  const claims = (audit.claims || []).map((c) => ({ ...c, confidence: confidenceScore(c) }));
  return JSON.stringify({ type: 'hallucination-hunter-claim-verification-report', version: 2, exportedAt: new Date().toISOString(), audit: { ...audit, claims }, summary: auditSummary(audit) }, null, 2);
}

function mdCell(s) { return String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }
const VERDICT_TEXT = { unverified: 'Unverified', supported: 'Supported', 'partially-supported': 'Partially supported', unsupported: 'Unsupported', 'false': 'False', 'not-checkable': 'Not checkable' };
const sigName = (id) => (SIGNATURES.find((s) => s.id === id) || { name: id }).name;

export function reportMarkdown(audit) {
  const sum = auditSummary(audit);
  const L = [];
  L.push('# Claim Verification Report: ' + (audit.title || 'Untitled audit'));
  L.push('');
  L.push('- Domain: ' + (audit.domain || 'General'));
  L.push('- Prepared: ' + (audit.updatedAt || audit.createdAt || new Date().toISOString()).slice(0, 10));
  L.push('- Claims: ' + sum.claims + ' · Flagged: ' + sum.flagged + ' · Reviewed: ' + sum.reviewed + ' · Average confidence: ' + (sum.avgConfidence ?? '—'));
  L.push('');
  L.push('## Summary by verdict');
  L.push('');
  L.push('| Verdict | Claims |');
  L.push('| --- | --- |');
  for (const v of VERDICTS) L.push('| ' + VERDICT_TEXT[v] + ' | ' + (sum.verdicts[v] || 0) + ' |');
  L.push('');
  L.push('## Claims');
  L.push('');
  L.push('| # | Claim | Type | Signatures | Verdict | Confidence |');
  L.push('| --- | --- | --- | --- | --- | --- |');
  (audit.claims || []).forEach((c, i) => {
    const conf = confidenceScore(c);
    L.push('| ' + (i + 1) + ' | ' + mdCell(c.text) + ' | ' + c.type + ' | ' + ((c.flags || []).map((f) => sigName(f.id)).join(', ') || '—') + ' | ' + (VERDICT_TEXT[c.verdict] || c.verdict) + ' | ' + conf + ' (' + confidenceLabel(conf) + ') |');
  });
  L.push('');
  L.push('## Verification detail');
  L.push('');
  (audit.claims || []).forEach((c, i) => {
    L.push('### Claim ' + (i + 1));
    L.push('');
    L.push('> ' + c.text);
    L.push('');
    for (const f of c.flags || []) L.push('- Signature: ' + sigName(f.id) + ' — ' + f.reason);
    for (const k of CHECKS) L.push('- ' + k.text + ' ' + ((c.checks && c.checks[k.id]) || 'not checked'));
    for (const s of c.sources || []) if (s && s.url) L.push('- Source: ' + (s.title ? s.title + ' — ' : '') + s.url);
    if (c.notes) L.push('- Notes: ' + c.notes);
    L.push('');
  });
  if (audit.notes) { L.push('## Reviewer notes'); L.push(''); L.push(audit.notes); L.push(''); }
  L.push('---');
  L.push('Generated with Hallucination Hunter. Copyright (c) 2026 ClayFolks. Verification aid; confirm against primary sources.');
  return L.join('\n');
}

export function downloadName(title, ext) {
  const base = String(title || 'claim-verification-report').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'claim-verification-report';
  return base + '.' + ext;
}
