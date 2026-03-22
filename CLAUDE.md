# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Elevait** — AI-powered career intelligence platform. Users submit a resume (or quick profile) and target role, then a 3-agent pipeline (Profiler → Gap Analyst → Strategist) produces a skill assessment, gap analysis with real job data, and a 90-day action plan. Additional features: follow-up chat, news feed, resume ATS evaluation, PDF export.

## Development Commands

### Backend (Python/FastAPI, port 8010)
```bash
cd backend
pip install -r requirements.txt
python main.py                    # runs uvicorn with reload on :8010
```

### Frontend (React/Vite, port 5180)
```bash
cd frontend
npm install
npm run dev                       # Vite dev server on :5180
npm run build                     # production build
```

### Pre-cache job data
```bash
python scripts/prescrape.py       # populates data/cached_jobs/ for common roles
```

## Architecture

### Backend (`backend/`)

- **`main.py`** — FastAPI app with all route definitions and lazy-initialized service singletons. Services are created on first request via `_init_services()` to avoid import-time side effects.
- **`agents/`** — AI agents, each wraps `ClaudeClient` with a domain-specific system prompt and JSON parsing:
  - `profiler.py` — Extracts skills, archetype, experience level from resume/profile
  - `gap_analyst.py` — Compares profile against real JDs (scraped via JobSpy), identifies gaps
  - `strategist.py` — Generates phased 90-day plan; also handles follow-up chat
  - `resume_evaluator.py` — Scores resume for ATS compatibility, format, content
- **`services/`** — Infrastructure services:
  - `claude_client.py` — OpenAI SDK pointed at TrueFoundry's API (OpenAI-compatible). Provides `chat()` (single-turn) and `chat_multi()` (multi-turn)
  - `job_scraper.py` — python-jobspy wrapper with file-based cache fallback (`JDCache`)
  - `news_scraper.py` — Google News RSS via feedparser
  - `resume_parser.py` — PDF (pdfplumber) and DOCX (python-docx) text extraction
  - `jd_cache.py` — File-based JSON cache in `data/cached_jobs/`
- **`models/schemas.py`** — All Pydantic models (request/response schemas)

### Frontend (`frontend/`)

React 18 + Vite 6 + TailwindCSS 3 + Framer Motion. Three-tab layout defined in `App.jsx`:
- **Analyze** — `LandingInput` → `AgentPipeline` → `ProfilerCard`, `GapAnalystCard`, `StrategistCard`, `ChatInterface`
- **News** — `NewsTab` (Inshorts-style cards from Google News RSS)
- **Resume Review** — `ResumeReviewTab` (upload + ATS scoring)

Uses `context/ThemeContext` for light/dark mode. Apple iOS-inspired glass UI design.

### Data Flow

1. Frontend POSTs to `/api/analyze` with resume text + target role
2. Backend runs pipeline sequentially: Profiler → Gap Analyst (scrapes real jobs) → Strategist
3. Each agent calls `ClaudeClient.chat()` with a structured system prompt, parses JSON from LLM response
4. Full result returned as `AnalyzeResponse` (profile + gaps + strategy + JDs used)

## Environment Variables

Configured in root `.env`, loaded by `claude_client.py` via python-dotenv:
- `TRUEFOUNDRY_API_KEY` — API key for the LLM endpoint
- `TRUEFOUNDRY_API_URL` — Full URL to the OpenAI-compatible completions endpoint (SDK strips `/chat/completions` suffix automatically)
- `claude_4_5_model` — Model identifier for the TrueFoundry deployment

## Key Patterns

- **Agents return JSON**: Each agent's system prompt instructs the LLM to output JSON. Agents parse responses with `json.loads()` and fall back to regex extraction on failure.
- **Lazy initialization**: All services are `None` at import time; `_init_services()` runs once on first API call.
- **File-based caching**: Job scraping results are cached as JSON files in `data/cached_jobs/` to avoid repeated scraping.
- **Saved news**: Bookmarked articles are persisted as individual JSON files in `data/saved_news/`.
