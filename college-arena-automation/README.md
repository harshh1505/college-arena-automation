# College Arena — Autonomous Daily YouTube Shorts Pipeline

Automated daily YouTube Shorts generation and publishing system for **College Arena** (`https://www.youtube.com/@college.arena01`).

---

## 1. Project Overview

Every day at **7:00 PM IST (13:30 UTC)**, this pipeline:
1. Checks publishing history (`history/published_topics.json`) to prevent duplicates and maintain a **60% evergreen / 40% latest education news** rolling 30-day mix.
2. Searches live official education sources (NTA, JoSAA, WBJEEB, UGC, AICTE, NIRF, university portals) via an approved Web Search API.
3. Runs a mandatory **Factual Verification Gate** with traceable URLs and strict placement-data rules (never inventing placement numbers).
4. Generates a structured infographic script via the **Gemini API** (`@google/genai`), validated with `zod`.
5. Renders a **1080 × 1920** educational infographic poster across **10 distinct templates** using Gemini image backgrounds + deterministic SVG/`@resvg/resvg-js` + `sharp` composition.
6. Converts the poster into a **22–32 second, 1080 × 1920, 30 FPS H.264 + AAC MP4** animated Short with slow zoom, timed motion cards, animated progress bar, and licensed background music via **FFmpeg**.
7. Validates the MP4 with **FFprobe**.
8. Authenticates the College Arena YouTube channel via **OAuth 2.0**, uploads via **YouTube Data API v3**, verifies upload status, and commits updated history JSON files back to Git.

---

## 2. Architecture

Zero-database, zero-SaaS architecture:
- **Scheduler & Runner:** GitHub Actions (`.github/workflows/daily-shorts.yml`)
- **Runtime:** Node.js 22 + TypeScript + npm
- **AI & Search:** `@google/genai` (`gemini-2.5-flash` & `gemini-3.1-flash-image`) + Tavily/Serper Search API
- **Graphics & Video:** `@resvg/resvg-js` + `sharp` + `ffmpeg` / `ffprobe`
- **Publishing & Analytics:** `googleapis` (YouTube Data API v3 + YouTube Analytics API v2)
- **Persistence:** `history/published_topics.json`, `history/published_videos.json`, `history/analytics.json` committed to Git
- **Temporary Artifacts:** GitHub Actions workflow artifacts (14-day retention)

---

## 3. Installation

```bash
cd college-arena-automation
cp .env.example .env
npm ci
```

---

## 4. Node.js Requirements

- **Node.js >= 20.0.0** (Node.js 22 LTS recommended; `.github/workflows/daily-shorts.yml` uses Node 22).
- **npm >= 10**.
- **FFmpeg & FFprobe**: Uses system `ffmpeg`/`ffprobe` if installed, or automatically falls back to `ffmpeg-static` / `ffprobe-static`.

---

## 5. Gemini API Setup

1. Open [Google AI Studio](https://aistudio.google.com/apikey) and create an API key.
2. Set `GEMINI_API_KEY` in `.env` (local) or GitHub Secrets (production).
3. Default models (configurable in `.env`):
   - Text/Research/Script: `gemini-2.5-flash`
   - Background Image Generation: `gemini-3.1-flash-image`

---

## 6. Search API Setup

Configure `SEARCH_API_KEY` using either:
- **Tavily Search API** (`https://tavily.com/`, keys start with `tvly-`) — recommended.
- **Serper Google Search API** (`https://serper.dev/`, set `SEARCH_PROVIDER=serper`).

---

## 7. YouTube Data API Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Create/select a project and enable **YouTube Data API v3** and (optionally) **YouTube Analytics API**.
3. Configure the **OAuth consent screen** (External or Internal) and add your College Arena Google account as a test user if the app is in Testing mode.
4. Create **OAuth 2.0 Client ID** credentials (Desktop app or Web application with `http://localhost` redirect).

> **Important Note on Public Uploads:** Unverified Google Cloud OAuth projects are restricted by YouTube to `private` uploads until Google completes an API audit. Test with `YOUTUBE_PRIVACY_STATUS=unlisted` or `private` first, and complete Google's OAuth verification/audit before relying on `public` automated publishing.

---

## 8. OAuth Setup

Generate a long-lived `YOUTUBE_REFRESH_TOKEN` with scopes:
- `https://www.googleapis.com/auth/youtube.upload`
- `https://www.googleapis.com/auth/youtube.readonly` (for `channels.list` channel identity verification)
- `https://www.googleapis.com/auth/yt-analytics.readonly` (optional, for `npm run analytics`)

Set:
- `YOUTUBE_CLIENT_ID`
- `YOUTUBE_CLIENT_SECRET`
- `YOUTUBE_REFRESH_TOKEN`
- `YOUTUBE_CHANNEL_ID` (the exact `UC...` channel ID of `@college.arena01`)

---

## 9. GitHub Secrets Configuration

In your GitHub repository: **Settings → Secrets and variables → Actions → New repository secret**:
- `GEMINI_API_KEY`
- `SEARCH_API_KEY`
- `YOUTUBE_CLIENT_ID`
- `YOUTUBE_CLIENT_SECRET`
- `YOUTUBE_REFRESH_TOKEN`
- `YOUTUBE_CHANNEL_ID`

---

## 10. Music Licensing Requirements

Place royalty-free or properly licensed `.mp3` / `.wav` / `.m4a` tracks in `assets/music/` and document each file in `assets/music/licenses.json`:
```json
[
  {
    "filename": "track-name.mp3",
    "title": "Track Title",
    "artist": "Artist Name",
    "license": "CC BY 4.0 / Royalty-Free Commercial License",
    "source_url": "https://..."
  }
]
```
The pipeline **refuses** to use any audio file not documented in `assets/music/licenses.json`. If `assets/music/` is empty, it synthesizes an original CC0 ambient pad track using FFmpeg.

---

## 11. Manual Execution

```bash
cd college-arena-automation

# Validate environment & FFmpeg
npm run validate:env

# Dry run (generates poster, video, metadata without uploading to YouTube)
DRY_RUN=true npm start

# Unlisted test upload
YOUTUBE_PRIVACY_STATUS=unlisted npm start

# Production run
npm start

# Run automated unit & rendering tests
npm test
```

You can also trigger the workflow manually from **GitHub → Actions → College Arena Daily YouTube Shorts → Run workflow**.

---

## 12. Automated Scheduling

Configured in `../.github/workflows/daily-shorts.yml`:
```yaml
on:
  schedule:
    - cron: '30 13 * * *' # 13:30 UTC = 7:00 PM IST
```
- Uses `concurrency` to prevent overlapping runs.
- Enforces daily idempotency via `history/published_topics.json` (`published_date` in `Asia/Kolkata` IST).

---

## 13. Troubleshooting

- **`Missing required environment variables`**: Check `.env` locally or GitHub Repository Secrets.
- **`CHANNEL_MISMATCH`**: Verify `YOUTUBE_CHANNEL_ID` matches the authenticated channel (`@college.arena01`).
- **`Video was uploaded as "private" instead of "public"`**: Your Google Cloud OAuth project is unverified; submit for Google Cloud YouTube API audit.
- **Git push conflict**: The workflow retries `git pull --rebase` 3 times. If it still fails, download `history/` from the workflow artifact and commit manually—do **not** re-run the upload.

---

## 14. Video Output Location

- Posters: `output/posters/<date>-<slug>.png`
- Videos: `output/videos/<date>-<slug>.mp4`
- Metadata & Research: `output/metadata/<date>-<slug>.json`
- Logs: `logs/pipeline-<date>.log`

---

## 15. Publishing History

- `history/published_topics.json`: Topics, categories, content types, templates, dates, and YouTube URLs.
- `history/published_videos.json`: Full video records including local paths, privacy status, and source URLs.
- `history/analytics.json`: 24h / 7d / 30d YouTube Analytics snapshots.

---

## 16. How to Change Publishing Time

Edit the UTC cron expression in `../.github/workflows/daily-shorts.yml`.
Remember: **IST = UTC + 5:30**. For example, 7:00 PM IST = `30 13 * * *`.

---

## 17. How to Pause and Resume Automation

- **Pause:** Go to **GitHub → Actions → College Arena Daily YouTube Shorts → `...` → Disable workflow**, or comment out the `schedule:` block.
- **Resume:** Click **Enable workflow** in GitHub Actions.
