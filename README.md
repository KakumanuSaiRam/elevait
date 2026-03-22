# Elevait — Elevate Your Career with AI

AI-powered career intelligence platform with 4 specialized agents, real job market data, career news feed, and resume evaluation.

**Design:** Apple iOS-inspired fluid glass UI with light/dark mode toggle. Blue accent palette chosen for trust, intelligence, and professionalism.

## Features

| Tab | Feature | Description |
|-----|---------|-------------|
| Analyze | AI Skill Profiling | 3-agent pipeline: Profiler, Gap Analyst, Strategist |
| Analyze | Real Job Data | Live scraping from Indeed + Google Jobs via JobSpy |
| Analyze | 90-Day Roadmap | Phased strategy with tasks, hours, portfolio projects |
| Analyze | Follow-up Chat | Conversational AI coach for plan adjustments |
| News | Job News Feed | Inshorts-style cards with real Google News RSS data |
| News | Role-specific News | Filtered by target role, current role, and skills |
| News | Save & Share | Bookmark articles, share via native share or clipboard |
| Resume | PDF/DOCX Upload | Drag & drop resume upload with text extraction |
| Resume | ATS Score | AI evaluation of ATS compatibility (0-100) |
| Resume | Format Review | Section-by-section analysis with improvement suggestions |
| Resume | Keyword Analysis | Missing keywords based on target role |
| All | PDF Export | Download strategy as PDF report |
| All | Light/Dark Mode | iOS-style theme toggle |
| All | Responsive | Works on mobile (375px) through ultrawide (2560px) |

## Ports

| Service  | Port  | URL                        |
|----------|-------|----------------------------|
| Backend  | 8010  | http://localhost:8010      |
| Frontend | 5180  | http://localhost:5180      |

## Quick Start

### 1. Environment Setup

Create a `.env` file in the project root:

```env
TRUEFOUNDRY_API_ENDPOINT=https://your-truefoundry-endpoint
TRUEFOUNDRY_API_KEY=your-api-key
TRUEFOUNDRY_MODEL_NAME=your-model-name
```

### 2. Backend

```bash
cd backend
pip install -r requirements.txt
python main.py
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5180 in your browser.

## API Endpoints

| Method | Endpoint              | Description                          |
|--------|-----------------------|--------------------------------------|
| GET    | /api/health           | Health check                         |
| POST   | /api/analyze          | Full 3-agent pipeline                |
| POST   | /api/chat             | Follow-up conversation               |
| GET    | /api/scrape-jobs      | On-demand job scraping               |
| POST   | /api/export-pdf       | Export strategy as PDF               |
| POST   | /api/upload-resume    | Upload PDF/DOCX resume               |
| POST   | /api/evaluate-resume  | AI resume format evaluation          |
| GET    | /api/news             | Job news feed (Google News RSS)      |
| POST   | /api/news/save        | Save a news article                  |
| GET    | /api/news/saved       | Get saved articles                   |

## Architecture

```
elevait/
├── backend/
│   ├── agents/
│   │   ├── profiler.py          # Skill extraction agent
│   │   ├── gap_analyst.py       # Gap analysis with real JDs
│   │   ├── strategist.py        # Action plan + chat
│   │   └── resume_evaluator.py  # Resume ATS/format scoring
│   ├── services/
│   │   ├── claude_client.py     # TrueFoundry API wrapper
│   │   ├── job_scraper.py       # JobSpy integration
│   │   ├── news_scraper.py      # Google News RSS (free)
│   │   ├── resume_parser.py     # PDF/DOCX text extraction
│   │   └── jd_cache.py          # File-based cache
│   ├── models/schemas.py        # Pydantic models
│   └── main.py                  # FastAPI app
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Main app + tab navigation
│   │   ├── context/ThemeContext  # Light/dark theme
│   │   └── components/
│   │       ├── LandingInput     # Resume input + quick profile
│   │       ├── AgentPipeline    # Analysis progress display
│   │       ├── ProfilerCard     # Skills assessment
│   │       ├── GapAnalystCard   # Gap analysis + readiness
│   │       ├── StrategistCard   # 90-day roadmap
│   │       ├── NewsTab          # Inshorts-style news feed
│   │       ├── ResumeReviewTab  # Resume upload + evaluation
│   │       └── ...              # Chat, Export, Jobs, etc.
│   └── package.json
└── scripts/prescrape.py         # Pre-cache job data
```

## Deployment

### ngrok (Quick team sharing)

```bash
# Terminal 1
cd backend && python main.py

# Terminal 2
cd frontend && npm run dev

# Terminal 3
ngrok http 8010
```

### Railway + Vercel (Production)

**Backend:** Push `backend/` to Railway, set TRUEFOUNDRY_* env vars.
**Frontend:** Push `frontend/` to Vercel, set `VITE_API_URL` to Railway URL.

## Tech Stack

- **Backend**: Python 3.11+, FastAPI, Uvicorn
- **Job Scraping**: python-jobspy (Indeed, Google Jobs)
- **News**: Google News RSS via feedparser (free, no API key)
- **Resume Parsing**: pdfplumber (PDF), python-docx (DOCX)
- **AI**: TrueFoundry API (OpenAI-compatible)
- **Frontend**: React 18, Vite 6, TailwindCSS 3, Framer Motion
- **PDF Export**: fpdf2

## Future Sub-products

- **InterviewAI**: Mock interview Q&A generated from identified skill gaps + target role JDs
- **SalaryIQ**: Salary benchmarking using scraped compensation data
- **NetworkAI**: Networking strategy and LinkedIn optimization
