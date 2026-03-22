"""
Career Copilot -- FastAPI backend.

Runs on port 8010.  CORS allows http://localhost:5180 (Vite frontend).
"""

import io
import json
import logging
import os
import sys
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel as _BaseModel

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger("career_copilot")

# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------
app = FastAPI(
    title="Career Copilot API",
    version="1.0.0",
    description="AI-powered career gap analysis and strategy builder",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5180", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Lazy-initialised singletons (avoids import-time side-effects in tests)
# ---------------------------------------------------------------------------
_claude_client = None
_job_scraper = None
_resume_parser = None
_resume_evaluator = None
_news_scraper = None


def _init_services():
    global _claude_client, _job_scraper
    global _resume_parser, _resume_evaluator, _news_scraper
    if _claude_client is not None:
        return

    from services.claude_client import ClaudeClient
    from services.job_scraper import JobScraper
    from services.resume_parser import ResumeParser
    from services.news_scraper import NewsScraper
    from agents.resume_evaluator import ResumeEvaluatorAgent

    cache_dir = os.path.join(os.path.dirname(__file__), "..", "data", "cached_jobs")
    saved_news_dir = os.path.join(os.path.dirname(__file__), "..", "data", "saved_news")
    os.makedirs(saved_news_dir, exist_ok=True)

    _claude_client = ClaudeClient()
    _job_scraper = JobScraper(cache_dir=cache_dir)
    _resume_parser = ResumeParser()
    _resume_evaluator = ResumeEvaluatorAgent(_claude_client)
    _news_scraper = NewsScraper()
    logger.info("All services initialised")


# ---------------------------------------------------------------------------
# Schemas (imported here to keep router code clean)
# ---------------------------------------------------------------------------
from models.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ChatRequest,
    ChatResponse,
    FeedbackRequest,
    GapAnalysis,
    GapDetail,
    GapUpdateRequest,
    JobResult,
    MatchedSkill,
    NewsArticle,
    NewsResponse,
    Phase,
    PortfolioProject,
    ProfilerResult,
    ResumeEvalResult,
    SkillDetail,
    Strategy,
    StrategyTask,
)

# ---------------------------------------------------------------------------
# Dict-to-Pydantic helpers (used by LangGraph pipeline endpoints)
# ---------------------------------------------------------------------------


def _dict_to_profiler_result(data: dict) -> ProfilerResult:
    if not data:
        return ProfilerResult()
    return ProfilerResult(
        skills=[SkillDetail(**s) if isinstance(s, dict) else SkillDetail(name=str(s)) for s in data.get("skills", [])],
        archetype=data.get("archetype", ""),
        years_experience=int(data.get("years_experience", 0)),
        strengths=data.get("strengths", []),
        current_level=data.get("current_level", ""),
        transferable_skills=data.get("transferable_skills", []),
    )


def _dict_to_gap_analysis(data: dict) -> GapAnalysis:
    if not data:
        return GapAnalysis()
    return GapAnalysis(
        readiness_score=int(data.get("readiness_score", 0)),
        target_role=data.get("target_role", ""),
        market_insights=data.get("market_insights", ""),
        matched_skills=[MatchedSkill(**m) if isinstance(m, dict) else MatchedSkill(name=str(m)) for m in data.get("matched_skills", [])],
        gaps=[GapDetail(**g) if isinstance(g, dict) else GapDetail(skill=str(g)) for g in data.get("gaps", [])],
        summary=data.get("summary", ""),
        score_breakdown=data.get("score_breakdown"),
        score_explanation=data.get("score_explanation", ""),
        score_formula=data.get("score_formula", ""),
        confidence_band=int(data.get("confidence_band", 10)),
    )


def _dict_to_strategy(data: dict) -> Strategy:
    if not data:
        return Strategy()
    phases = []
    for p in data.get("phases", []):
        if isinstance(p, dict):
            tasks = [StrategyTask(**t) if isinstance(t, dict) else StrategyTask(task=str(t)) for t in p.get("tasks", [])]
            phases.append(Phase(name=p.get("name", ""), days=str(p.get("days", "")), focus=p.get("focus", ""), tasks=tasks))
    return Strategy(
        phases=phases,
        priority_stack=data.get("priority_stack", []),
        skip_list=data.get("skip_list", []),
        portfolio_projects=[PortfolioProject(**pp) if isinstance(pp, dict) else PortfolioProject(project=str(pp)) for pp in data.get("portfolio_projects", [])],
        weekly_hours_needed=int(data.get("weekly_hours_needed", 15)),
        ready_by_date=data.get("ready_by_date", ""),
    )


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "career-copilot-backend"}


# -- POST /api/analyze-stream (SSE) ----------------------------------------


@app.post("/api/analyze-stream")
async def analyze_stream(req: AnalyzeRequest):
    """Stream analysis results as each agent completes via SSE."""
    from graph.pipeline import get_pipeline

    if not req.resume_text and not req.quick_profile:
        raise HTTPException(status_code=400, detail="Provide either resume_text or quick_profile")

    initial_state = {
        "resume_text": req.resume_text or "",
        "quick_profile": req.quick_profile.model_dump() if req.quick_profile else None,
        "target_role": req.target_role,
        "target_location": req.target_location or "Remote",
        "target_jd": req.target_jd,
        "errors": [],
        "retry_count": 0,
        "node_messages": [],
        "current_node": "",
        "scraped_jobs": [],
        "jd_snippets": [],
        "profiler_confidence": 0.0,
        "strategy_valid": True,
    }

    pipeline = get_pipeline()

    async def event_generator():
        import asyncio

        # Run pipeline synchronously in a thread (LangGraph nodes use sync ClaudeClient)
        def run_pipeline():
            results = {}
            for event in pipeline.stream(initial_state, stream_mode="updates"):
                for node_name, state_update in event.items():
                    results.update(state_update)
                    # Yield event data
                    messages = state_update.get("node_messages", [])
                    msg = messages[-1].get("message", "") if messages else ""
                    yield {
                        "node": node_name,
                        "message": msg,
                        "data": state_update,
                    }
            yield {"node": "__done__", "message": "Analysis complete", "data": results}

        # Run in thread and yield SSE events
        import queue
        import threading

        q = queue.Queue()

        def worker():
            try:
                for event in run_pipeline():
                    q.put(event)
            except Exception as e:
                q.put({"node": "__error__", "message": str(e), "data": {}})
            finally:
                q.put(None)  # sentinel

        thread = threading.Thread(target=worker, daemon=True)
        thread.start()

        while True:
            # Check queue with timeout to allow async cancellation
            try:
                event = await asyncio.get_event_loop().run_in_executor(None, lambda: q.get(timeout=1))
            except queue.Empty:
                continue

            if event is None:
                break

            # Map node names to frontend-friendly agent names
            node_to_agent = {
                "profiler": "profiler",
                "profiler_validator": "profiler",
                "scrape_jobs": "gap_analyst",
                "broaden_search": "gap_analyst",
                "gap_analyst": "gap_analyst",
                "strategist": "strategist",
                "strategy_validator": "strategist",
                "judge": "judge",
                "retry_profiler": "profiler",
                "retry_strategist": "strategist",
            }

            agent = node_to_agent.get(event["node"], event["node"])
            data = event.get("data", {})

            # Extract tools_used and confidence from node_messages
            node_msgs = data.get("node_messages", [])
            latest_msg = node_msgs[-1] if node_msgs else {}
            tools_used = latest_msg.get("tools_used", []) if isinstance(latest_msg, dict) else []
            confidence = latest_msg.get("confidence") if isinstance(latest_msg, dict) else None

            payload = {
                "node": event["node"],
                "agent": agent,
                "message": event["message"],
                "tools_used": tools_used,
                "confidence": confidence,
            }

            # Include partial results for completed agents
            if "profiler_result" in data and data["profiler_result"]:
                payload["profiler_result"] = data["profiler_result"]
            if "gap_analysis" in data and data["gap_analysis"]:
                payload["gap_analysis"] = data["gap_analysis"]
            if "strategy" in data and data["strategy"]:
                payload["strategy"] = data["strategy"]
            if "judge_evaluation" in data and data["judge_evaluation"]:
                payload["judge_evaluation"] = data["judge_evaluation"]

            # Final results
            if event["node"] == "__done__":
                payload["complete"] = True
                payload["profiler_result"] = data.get("profiler_result")
                payload["gap_analysis"] = data.get("gap_analysis")
                payload["strategy"] = data.get("strategy")
                payload["errors"] = data.get("errors", [])
                payload["judge_evaluation"] = data.get("judge_evaluation")
                # Get real JDs
                try:
                    raw_jobs = data.get("scraped_jobs", [])
                    payload["real_jds_used"] = [_safe_job_result(j).model_dump() for j in raw_jobs[:10]]
                except Exception:
                    payload["real_jds_used"] = []

            yield f"data: {json.dumps(payload, default=str)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# -- POST /api/analyze (sync fallback) -------------------------------------


@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze(req: AnalyzeRequest):
    """Run the full pipeline (non-streaming fallback)."""
    from graph.pipeline import get_pipeline

    if not req.resume_text and not req.quick_profile:
        raise HTTPException(status_code=400, detail="Provide either resume_text or quick_profile")

    initial_state = {
        "resume_text": req.resume_text or "",
        "quick_profile": req.quick_profile.model_dump() if req.quick_profile else None,
        "target_role": req.target_role,
        "target_location": req.target_location or "Remote",
        "target_jd": req.target_jd,
        "errors": [],
        "retry_count": 0,
        "node_messages": [],
        "current_node": "",
        "scraped_jobs": [],
        "jd_snippets": [],
        "profiler_confidence": 0.0,
        "strategy_valid": True,
    }

    pipeline = get_pipeline()

    try:
        # Run synchronously
        final_state = pipeline.invoke(initial_state)

        # Convert to response models
        profiler_data = final_state.get("profiler_result") or {}
        gap_data = final_state.get("gap_analysis") or {}
        strategy_data = final_state.get("strategy") or {}

        # Build Pydantic models from dicts
        profiler_result = _dict_to_profiler_result(profiler_data)
        gap_analysis = _dict_to_gap_analysis(gap_data)
        strategy = _dict_to_strategy(strategy_data)

        # Get JDs
        raw_jobs = final_state.get("scraped_jobs", [])
        real_jds = [_safe_job_result(j) for j in raw_jobs[:10]]

        return AnalyzeResponse(
            profiler_result=profiler_result,
            gap_analysis=gap_analysis,
            strategy=strategy,
            real_jds_used=real_jds,
        )
    except Exception as exc:
        logger.error("Pipeline failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Analysis pipeline error: {exc}")


# -- POST /api/chat --------------------------------------------------------


@app.post("/api/chat", response_model=ChatResponse)
async def chat(req: ChatRequest):
    """Follow-up conversational endpoint."""
    _init_services()

    logger.info("POST /api/chat  message_len=%d", len(req.message))

    try:
        from agents.strategist import StrategistAgent

        strategist = StrategistAgent(_claude_client)
        result = strategist.chat(
            message=req.message,
            context=req.context,
        )
        return ChatResponse(
            response=result.get("response", ""),
            updated_readiness_score=result.get("updated_readiness_score"),
            updated_plan=result.get("updated_plan"),
        )
    except Exception as exc:
        logger.error("Chat failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Chat error: {exc}")


# -- POST /api/feedback ----------------------------------------------------


@app.post("/api/feedback")
async def submit_feedback(req: FeedbackRequest):
    """Store user feedback for continuous improvement."""
    from datetime import datetime

    logger.info(
        "POST /api/feedback  rating=%s  section=%s  target_role=%s  type=%s",
        req.rating,
        req.section,
        req.target_role or "(none)",
        req.feedback_type or "(none)",
    )

    try:
        feedback_dir = os.path.join(os.path.dirname(__file__), "..", "data", "feedback")
        os.makedirs(feedback_dir, exist_ok=True)

        feedback = {
            "timestamp": datetime.now().isoformat(),
            "analysis_id": req.analysis_id,
            "target_role": req.target_role,
            "feedback_type": req.feedback_type,
            "rating": req.rating,
            "comment": req.comment,
            "section": req.section,
            "corrections": req.corrections,
        }

        # Append to feedback log (JSONL format for easy aggregation)
        log_path = os.path.join(feedback_dir, "feedback_log.jsonl")
        with open(log_path, "a") as f:
            f.write(json.dumps(feedback) + "\n")

        return {"status": "saved", "message": "Thank you for your feedback. This helps improve the platform."}
    except Exception as exc:
        logger.error("Feedback save failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Feedback error: {exc}")


# -- GET /api/feedback/stats -----------------------------------------------


@app.get("/api/feedback/stats")
async def feedback_stats():
    """Get aggregate feedback statistics."""
    feedback_dir = os.path.join(os.path.dirname(__file__), "..", "data", "feedback")
    log_path = os.path.join(feedback_dir, "feedback_log.jsonl")

    if not os.path.exists(log_path):
        return {"total": 0, "avg_rating": 0, "sections": {}}

    total = 0
    ratings = []
    sections = {}
    try:
        with open(log_path) as f:
            for line in f:
                try:
                    fb = json.loads(line.strip())
                    total += 1
                    if fb.get("rating"):
                        ratings.append(fb["rating"])
                    section = fb.get("section", "unknown")
                    sections[section] = sections.get(section, 0) + 1
                except json.JSONDecodeError:
                    continue
    except Exception as exc:
        logger.error("Feedback stats read failed: %s", exc, exc_info=True)
        return {"total": 0, "avg_rating": 0, "sections": {}, "error": str(exc)[:100]}

    return {
        "total": total,
        "avg_rating": round(sum(ratings) / max(len(ratings), 1), 1),
        "sections": sections,
    }


# -- POST /api/update-gap ---------------------------------------------------


@app.post("/api/update-gap")
async def update_gap(req: GapUpdateRequest):
    """User marks a gap as known/irrelevant. Recalculates score deterministically."""
    from services.scoring import compute_readiness_score

    new_matched = list(req.matched_skills)
    new_gaps = [g for g in req.gaps if g.get("skill", "").lower() != req.skill_name.lower()]

    if req.action == "mark_known":
        # Move from gaps to matched
        moved_gap = next((g for g in req.gaps if g.get("skill", "").lower() == req.skill_name.lower()), None)
        if moved_gap:
            new_matched.append({"name": moved_gap["skill"], "current": "self-reported", "required": "required", "status": "met"})

    # Recalculate deterministically — instant, no LLM call
    new_score = compute_readiness_score(new_matched, new_gaps, req.profiler_result, req.jd_count)

    return {
        "matched_skills": new_matched,
        "gaps": new_gaps,
        "readiness_score": new_score["score"],
        "score_breakdown": new_score["breakdown"],
        "score_explanation": new_score["explanation"],
        "confidence_band": new_score["confidence_band"],
    }


# -- GET /api/scrape-jobs ---------------------------------------------------


@app.get("/api/scrape-jobs")
async def scrape_jobs(
    role: str = Query(..., description="Job title to search for"),
    location: str = Query("Remote", description="Location"),
    count: int = Query(10, ge=1, le=50, description="Number of results"),
):
    """Scrape (or return cached) job listings."""
    _init_services()

    logger.info("GET /api/scrape-jobs  role=%s  location=%s  count=%d", role, location, count)

    try:
        jobs = _job_scraper.scrape(role=role, location=location, results_wanted=count)
        return {
            "count": len(jobs),
            "jobs": [_safe_job_result(j) for j in jobs],
        }
    except Exception as exc:
        logger.error("Scrape failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Scrape error: {exc}")


# -- POST /api/export-pdf --------------------------------------------------


@app.post("/api/export-pdf")
async def export_pdf(request: Request):
    """Generate a PDF report from a strategy JSON body."""
    _init_services()

    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON body")

    strategy_data = body.get("strategy")
    gap_data = body.get("gap_analysis")
    profile_data = body.get("profiler_result")

    if not strategy_data:
        raise HTTPException(status_code=400, detail="Missing 'strategy' in body")

    try:
        pdf_bytes = _generate_pdf(
            strategy=strategy_data,
            gap_analysis=gap_data,
            profiler_result=profile_data,
        )
        return StreamingResponse(
            io.BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=career_strategy.pdf"},
        )
    except Exception as exc:
        logger.error("PDF generation failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"PDF generation error: {exc}")


# -- POST /api/upload-resume ------------------------------------------------


ALLOWED_RESUME_EXTENSIONS = {".pdf", ".docx", ".doc"}


@app.post("/api/upload-resume")
async def upload_resume(file: UploadFile = File(...)):
    """Accept a PDF or DOCX resume upload, extract text, and return it."""
    _init_services()

    filename = file.filename or ""
    ext = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""

    if ext not in ALLOWED_RESUME_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Accepted: .pdf, .docx",
        )

    logger.info("POST /api/upload-resume  filename=%s", filename)

    try:
        file_bytes = await file.read()
    except Exception as exc:
        logger.error("Failed to read uploaded file: %s", exc, exc_info=True)
        raise HTTPException(status_code=400, detail="Could not read uploaded file")

    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    resume_text = _resume_parser.parse(file_bytes, filename)

    if not resume_text.strip():
        raise HTTPException(
            status_code=422,
            detail="Could not extract text from the uploaded file. Please try a different format.",
        )

    word_count = len(resume_text.split())
    logger.info("Resume parsed  words=%d  filename=%s", word_count, filename)

    return {
        "resume_text": resume_text,
        "filename": filename,
        "word_count": word_count,
    }


# -- POST /api/evaluate-resume ---------------------------------------------


class _EvaluateResumeRequest(_BaseModel):
    resume_text: str
    target_role: str = ""


@app.post("/api/evaluate-resume", response_model=ResumeEvalResult)
async def evaluate_resume(req: _EvaluateResumeRequest):
    """Evaluate resume format and quality using the ResumeEvaluatorAgent."""
    _init_services()

    if not req.resume_text or not req.resume_text.strip():
        raise HTTPException(status_code=400, detail="resume_text is required")

    logger.info(
        "POST /api/evaluate-resume  text_len=%d  target_role=%s",
        len(req.resume_text),
        req.target_role or "(none)",
    )

    try:
        result = _resume_evaluator.evaluate(
            resume_text=req.resume_text,
            target_role=req.target_role,
        )
        return ResumeEvalResult(**result)
    except Exception as exc:
        logger.error("Resume evaluation failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Resume evaluation error: {exc}")


# -- GET /api/news ----------------------------------------------------------


@app.get("/api/news", response_model=NewsResponse)
async def get_news(
    target_role: str = Query("", description="Target role for role-specific news"),
    current_role: str = Query("", description="Current role for career growth news"),
):
    """Fetch categorised career news from Google News RSS."""
    _init_services()

    logger.info(
        "GET /api/news  target_role=%s  current_role=%s",
        target_role or "(none)",
        current_role or "(none)",
    )

    try:
        raw = _news_scraper.fetch_role_news(
            target_role=target_role,
            current_role=current_role,
        )
        return NewsResponse(
            trending=[NewsArticle(**a) for a in raw.get("trending", [])],
            target_role=[NewsArticle(**a) for a in raw.get("target_role", [])],
            current_role=[NewsArticle(**a) for a in raw.get("current_role", [])],
            skills=[NewsArticle(**a) for a in raw.get("skills", [])],
        )
    except Exception as exc:
        logger.error("News fetch failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"News fetch error: {exc}")


# -- POST /api/news/save ---------------------------------------------------


class _SaveNewsRequest(_BaseModel):
    article_id: str
    article: Dict[str, Any]


def _saved_news_dir() -> str:
    d = os.path.join(os.path.dirname(__file__), "..", "data", "saved_news")
    os.makedirs(d, exist_ok=True)
    return d


@app.post("/api/news/save")
async def save_news(req: _SaveNewsRequest):
    """Persist a news article to disk as JSON."""
    _init_services()

    logger.info("POST /api/news/save  article_id=%s", req.article_id)

    try:
        path = os.path.join(_saved_news_dir(), f"{req.article_id}.json")
        data = {**req.article, "id": req.article_id, "saved": True}
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        return {"saved": True}
    except Exception as exc:
        logger.error("Save news failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Save news error: {exc}")


# -- GET /api/news/saved ----------------------------------------------------


@app.get("/api/news/saved")
async def get_saved_news():
    """Return all saved news articles."""
    _init_services()

    logger.info("GET /api/news/saved")

    try:
        saved_dir = _saved_news_dir()
        articles = []
        if os.path.isdir(saved_dir):
            for fname in sorted(os.listdir(saved_dir)):
                if fname.endswith(".json"):
                    fpath = os.path.join(saved_dir, fname)
                    try:
                        with open(fpath, "r", encoding="utf-8") as f:
                            articles.append(json.load(f))
                    except (json.JSONDecodeError, IOError) as e:
                        logger.warning("Skipping corrupt saved article %s: %s", fname, e)
        return {"articles": articles}
    except Exception as exc:
        logger.error("Get saved news failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Get saved news error: {exc}")


# ---------------------------------------------------------------------------
# PDF generation helper
# ---------------------------------------------------------------------------


def _generate_pdf(
    strategy: Dict[str, Any],
    gap_analysis: Optional[Dict[str, Any]] = None,
    profiler_result: Optional[Dict[str, Any]] = None,
) -> bytes:
    """Build a career strategy PDF using fpdf2 and return raw bytes."""
    from fpdf import FPDF

    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # -- Title --
    pdf.set_font("Helvetica", "B", 20)
    pdf.cell(0, 12, "Career Strategy Report", new_x="LMARGIN", new_y="NEXT", align="C")
    pdf.ln(4)

    # -- Profile summary (if available) --
    if profiler_result:
        pdf.set_font("Helvetica", "B", 14)
        pdf.cell(0, 10, "Profile Summary", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        archetype = profiler_result.get("archetype", "N/A")
        level = profiler_result.get("current_level", "N/A")
        yrs = profiler_result.get("years_experience", "N/A")
        pdf.cell(0, 6, f"Archetype: {archetype}   |   Level: {level}   |   Experience: {yrs} yrs", new_x="LMARGIN", new_y="NEXT")
        strengths = profiler_result.get("strengths", [])
        if strengths:
            pdf.cell(0, 6, f"Strengths: {', '.join(str(s) for s in strengths)}", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(4)

    # -- Gap analysis summary (if available) --
    if gap_analysis:
        pdf.set_font("Helvetica", "B", 14)
        pdf.cell(0, 10, "Gap Analysis", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        readiness = gap_analysis.get("readiness_score", "N/A")
        target = gap_analysis.get("target_role", "N/A")
        pdf.cell(0, 6, f"Readiness Score: {readiness}%   |   Target Role: {target}", new_x="LMARGIN", new_y="NEXT")
        summary = gap_analysis.get("summary", "")
        if summary:
            pdf.multi_cell(0, 6, _safe_text(summary))
        gaps = gap_analysis.get("gaps", [])
        if gaps:
            pdf.ln(2)
            pdf.set_font("Helvetica", "B", 11)
            pdf.cell(0, 6, "Key Gaps:", new_x="LMARGIN", new_y="NEXT")
            pdf.set_font("Helvetica", "", 10)
            for g in gaps[:10]:
                skill = g.get("skill", "?")
                importance = g.get("importance", "")
                hours = g.get("estimated_hours", "?")
                pdf.cell(0, 6, f"  - {skill} ({importance}, ~{hours}h)", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(4)

    # -- Strategy phases --
    pdf.set_font("Helvetica", "B", 14)
    pdf.cell(0, 10, "Strategy Phases", new_x="LMARGIN", new_y="NEXT")

    for phase in strategy.get("phases", []):
        pdf.set_font("Helvetica", "B", 12)
        name = phase.get("name", "Phase")
        days = phase.get("days", "")
        focus = phase.get("focus", "")
        pdf.cell(0, 8, f"{name}  (Days {days})", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "I", 10)
        if focus:
            pdf.cell(0, 6, f"Focus: {focus}", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        for t in phase.get("tasks", []):
            task_text = t.get("task", "")
            hours = t.get("hours", "")
            priority = t.get("priority", "")
            line = f"  - [{priority}] {task_text} (~{hours}h)"
            pdf.multi_cell(0, 6, _safe_text(line))
        pdf.ln(3)

    # -- Priority stack --
    pstack = strategy.get("priority_stack", [])
    if pstack:
        pdf.set_font("Helvetica", "B", 14)
        pdf.cell(0, 10, "Priority Stack", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        for i, item in enumerate(pstack, 1):
            pdf.cell(0, 6, f"  {i}. {item}", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)

    # -- Portfolio projects --
    projects = strategy.get("portfolio_projects", [])
    if projects:
        pdf.set_font("Helvetica", "B", 14)
        pdf.cell(0, 10, "Portfolio Projects", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        for pp in projects:
            proj = pp.get("project", "")
            gap = pp.get("addresses_gap", "")
            hrs = pp.get("estimated_hours", "")
            pdf.multi_cell(0, 6, _safe_text(f"  - {proj} (addresses: {gap}, ~{hrs}h)"))
        pdf.ln(3)

    # -- Footer info --
    weekly = strategy.get("weekly_hours_needed", "")
    ready_by = strategy.get("ready_by_date", "")
    if weekly or ready_by:
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, f"Weekly Hours: {weekly}   |   Target Ready Date: {ready_by}", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(6)
    pdf.set_font("Helvetica", "I", 8)
    pdf.cell(0, 5, "Generated by Career Copilot", new_x="LMARGIN", new_y="NEXT", align="C")

    return pdf.output()


def _safe_text(text: str) -> str:
    """Replace characters that fpdf2 cannot encode in latin-1."""
    replacements = {
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2013": "-",
        "\u2014": "--",
        "\u2026": "...",
        "\u2022": "-",
        "\u00a0": " ",
    }
    for orig, repl in replacements.items():
        text = text.replace(orig, repl)
    # Fallback: strip any remaining non-latin1 chars
    return text.encode("latin-1", errors="replace").decode("latin-1")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _safe_job_result(job: Dict[str, Any]) -> JobResult:
    """Coerce a raw dict into a JobResult, handling missing/nan values."""
    import math

    def clean(val: Any) -> Any:
        if val is None:
            return None
        try:
            if isinstance(val, float) and math.isnan(val):
                return None
        except (TypeError, ValueError):
            pass
        if hasattr(val, "isoformat"):
            return val.isoformat()
        return val

    return JobResult(
        title=str(job.get("title") or "Unknown"),
        company=clean(job.get("company")),
        location=clean(job.get("location")),
        description=clean(job.get("description")),
        url=clean(job.get("url")),
        date_posted=str(clean(job.get("date_posted")) or "") if job.get("date_posted") else None,
        salary_min=_to_float(job.get("salary_min")),
        salary_max=_to_float(job.get("salary_max")),
        source=clean(job.get("source")),
    )


def _to_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        import math
        f = float(val)
        return None if math.isnan(f) else f
    except (ValueError, TypeError):
        return None


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8010,
        reload=True,
        log_level="info",
    )
