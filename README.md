# Hallucination Hunter

Hallucination Hunter is an AI Output Verification & Fact-Check Workbench. Paste AI-generated text or load a realistic domain audit, extract atomic claims, flag common hallucination signatures, run a structured verification checklist with source links and confidence scoring, track verification audit history, and export Claim Verification Reports.

**Live app:** https://clayfolks.github.io/hallucination-hunter/

## Languages and tech stack

| Part | Built with |
| --- | --- |
| Web app (PWA) | HTML5, CSS3, JavaScript (ES modules), no build step |
| Verification engine | JavaScript: sentence segmentation, claim extraction, claim typing, signature detection, confidence scoring |
| Domain audit samples and data | JSON and JavaScript data modules |
| REST API | Node.js (built-in HTTP server) |
| Mobile app | JavaScript, React Native (Expo) |
| Tests | Node.js built-in test runner |

## Workbench sections

- **Verification workbench:** paste any AI-generated text or load one of five domain audits (legal citations, financial filings, medical claims, technical API docs, historical statistics). The engine splits the text into atomic claims, classifies each claim by type, and flags hallucination signatures: fabricated or unverifiable citations, suspicious precision, temporal drift, entity conflation, ungrounded superlatives, and unsourced appeals to authority. Each claim has a six-point verification checklist (Pass / Unclear / Fail), source-link attachments, a verdict, reviewer confidence and notes. A confidence score from 0 to 100 combines checklist results, sources, signatures and verdict.
- **Signature guide:** definitions of the six signature types with verification steps.
- **Audit history:** saved audits in `localStorage`, with claim, flagged, reviewed and average-confidence columns.
- **Reports:** Claim Verification Report preview and export as Markdown, CSV or JSON, or a printable report that can be saved as PDF.

The domain audits are constructed examples written to contain typical hallucination patterns; the organizations, cases and figures in them are illustrative.

## Free vs. Pro

The web app is free for its core features. A one-time license key unlocks the rest.

**Free for everyone:**

- Paste any text and extract claims with signature flags
- 2 of 5 domain audits (legal citations and financial filings)
- Verification checklist, one source per claim, verdicts and confidence scores for the first 8 claims
- Up to 3 saved audits in history
- Signature guide
- Markdown report export

**Pro unlocks:**

- All 5 domain audits
- Verification of every extracted claim
- Multiple sources per claim and reviewer confidence
- Unlimited audit history
- CSV and JSON exports and printable PDF reports

- [$4.99 Hallucination Hunter Pro license](https://payhip.com/b/uF73g)
- [$24.99 Bundle 2](https://payhip.com/b/SZ2GI)
- [$29.99 ClayFolks All-Access Pass](https://payhip.com/b/DQT94)

To activate, click **Unlock Pro** and paste the license key from your download. Existing Hallucination Hunter and All-Access keys continue to work.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl/Cmd + Enter | Extract claims |
| Ctrl/Cmd + S | Save the audit to history |
| Alt + 1 … 4 | Switch sections |
| J / K | Next / previous claim |
| Ctrl/Cmd + P | Printable report (Pro) |
| ? | Show shortcuts |

## Run it

```bash
npm start        # web app and REST API on http://localhost:3000
npm test
npm run sync     # after editing data/ or web/core.js
```

The REST API keeps the earlier endpoints for rounds, checklists, scoring and source audits (`/api/health`, `/api/rounds`, `/api/checklist`, `/api/session`, `/api/score`, `/api/audit`). The React Native app in `mobile/` is the earlier companion app.

GitHub Pages serves the `gh-pages` branch, which contains the contents of `web/`.

## Privacy

Pasted text, claims, checklist results and sources stay in your browser.

## License

MIT. Copyright (c) 2026 ClayFolks. See [LICENSE](LICENSE).
