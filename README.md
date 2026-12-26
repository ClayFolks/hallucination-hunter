# Hallucination Hunter

AI tools write confident citations, numbers and quotes that are sometimes made up. This app trains you to catch them, then checks real sources against live databases.

**Live app:** https://clayfolks.github.io/hallucination-hunter/

## Train

22 rounds across four skills:

- **Fake citations:** find the invented paper, the wrong DOI, or the impossible date
- **Twisted stats:** compare a post with the source it quotes
- **Misleading charts:** cut-off axes, picked dates, uneven time steps and flipped scales, each redrawn fairly after you answer
- **Out-of-time quotes:** find the word or object that did not exist yet

You say how sure you are on every round. The app tracks accuracy, streaks and **calibration**, which is how well your confidence matches your results. Some rounds are honest on purpose, so marking everything as false will not work.

## Check a source

Paste up to 10 titles, citations, DOIs or web addresses. The app looks for:

- DOIs that do not exist, or that belong to a different paper
- Titles with no match, or with a near match that has changed wording
- Years and authors that do not agree with the record
- Retracted papers
- Archived copies of web pages

It uses [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/), [OpenAlex](https://docs.openalex.org/), the [Wayback Machine](https://archive.org/help/wayback_api.php) and the DOI.org registry. None of them needs a key. If they cannot be reached, the app uses `data/known-sources.json`, a short offline list, and says so. It never calls a source fake because a service was down.

A source that exists can still be misquoted. Read it before you rely on it.

There is also a 10-point checklist to use before you share something.

## Run it

```bash
npm start        # web app and API on http://localhost:3000
npm test
npm run sync     # after editing data/ or web/core.js
```

No packages to install for the web app or API (Node 20 or newer).

### REST API

| Method | Path | Input |
| --- | --- | --- |
| GET | `/api/health` | |
| GET | `/api/rounds` | |
| GET | `/api/session` | `?type=mixed` (or `citation`, `stat`, `chart`, `quote`) |
| GET | `/api/checklist` | |
| POST | `/api/score` | `{ "history": [{ "type": "stat", "correct": true, "confidence": 80 }] }` |
| POST | `/api/audit` | `{ "source": "10.1038/nature14539" }` or `{ "sources": [...] }` |

```bash
curl -X POST localhost:3000/api/audit -H 'Content-Type: application/json' \
  -d '{"source":"10.1038/nature14539"}'
```

### Mobile app (Expo)

```bash
cd mobile
npm install
npm start
```

## Training material

The genuine citations are real papers with metadata from Crossref. The fake citations, surveys, charts and quoted documents were written for this game, and their authors are invented. Edit `data/rounds.json` to add your own rounds.

## Layout

```
web/      installable web app, no build step
data/     rounds, checklist and offline source list
api/      REST API
mobile/   React Native app
tests/    engine tests
```

## Free vs. Pro

Hallucination Hunter is free for its core features (about 25% of the features). Pro unlocks the rest with a ClayFolks license key.

- [$4.99 Hallucination Hunter Pro License](https://payhip.com/b/uF73g)
- [$24.99 ClayFolks Bundle 2 (10 New Apps)](https://payhip.com/b/SZ2GI)
- [$29.99 ClayFolks All-Access Pass](https://payhip.com/b/DQT94)

To activate, click **Unlock Pro** in the app and paste the license key from your Payhip download. The key is checked on your device, and Pro stays unlocked in that browser until you click **Clear / Lock**.

## License

MIT. Copyright (c) 2026 ClayFolks.
