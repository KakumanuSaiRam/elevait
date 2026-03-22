"""
Pydantic models for the Career Copilot API.
"""

from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


# ── Request Models ──────────────────────────────────────────────────────────

class QuickProfile(BaseModel):
    current_role: str = Field(..., description="Current job title / role")
    years_experience: int = Field(..., description="Total years of professional experience")
    top_skills: List[str] = Field(..., description="Top skills the user already has")


class AnalyzeRequest(BaseModel):
    resume_text: Optional[str] = Field(None, description="Full resume text (paste or parsed)")
    quick_profile: Optional[QuickProfile] = Field(None, description="Quick profile if no resume")
    target_role: str = Field(..., description="Desired target role")
    target_location: Optional[str] = Field("Remote", description="Preferred job location")
    target_jd: Optional[str] = Field(None, description="Job description text for the target role")


class ChatRequest(BaseModel):
    message: str = Field(..., description="User follow-up message")
    context: Dict[str, Any] = Field(default_factory=dict, description="Conversation context from previous analysis")


# ── Profiler Result Models ──────────────────────────────────────────────────

class SkillDetail(BaseModel):
    name: str
    category: str = ""
    proficiency: str = ""
    evidence: List[str] = Field(default_factory=list)  # Resume text evidence


class ProfilerResult(BaseModel):
    skills: List[SkillDetail] = Field(default_factory=list)
    archetype: str = ""
    years_experience: int = 0
    strengths: List[str] = Field(default_factory=list)
    current_level: str = ""
    transferable_skills: List[str] = Field(default_factory=list)


# ── Gap Analysis Models ─────────────────────────────────────────────────────

class MatchedSkill(BaseModel):
    name: str
    current: str = ""
    required: str = ""
    status: str = ""  # "met", "partial", "missing"


class GapDetail(BaseModel):
    skill: str
    importance: str = ""  # "critical", "high", "medium", "low"
    found_in_jds: int = 0
    estimated_hours: int = 0
    resource: Dict[str, str] = Field(default_factory=dict)
    estimated_hours_min: Optional[int] = None
    estimated_hours_max: Optional[int] = None
    effort_basis: str = ""
    effort_source: str = ""
    effort_disclaimer: str = ""
    evidence_quotes: List[str] = Field(default_factory=list)  # JD excerpts that mention this gap


class GapAnalysis(BaseModel):
    readiness_score: int = 0
    target_role: str = ""
    market_insights: str = ""
    matched_skills: List[MatchedSkill] = Field(default_factory=list)
    gaps: List[GapDetail] = Field(default_factory=list)
    summary: str = ""
    score_breakdown: Optional[Dict[str, Any]] = Field(default=None, description="Deterministic score breakdown")
    score_explanation: str = ""
    score_formula: str = ""
    confidence_band: int = 10


# ── Gap Update Request ─────────────────────────────────────────────────────

class GapUpdateRequest(BaseModel):
    action: str  # "mark_known" or "mark_irrelevant"
    skill_name: str
    # Current state for recalculation
    matched_skills: List[Dict[str, Any]]
    gaps: List[Dict[str, Any]]
    profiler_result: Optional[Dict[str, Any]] = None
    jd_count: int = 0


# ── Strategy Models ─────────────────────────────────────────────────────────

class StrategyTask(BaseModel):
    task: str
    hours: int = 0
    priority: str = ""  # "critical", "high", "medium", "low"
    why: str = ""


class Phase(BaseModel):
    name: str
    days: str = ""
    focus: str = ""
    tasks: List[StrategyTask] = Field(default_factory=list)


class PortfolioProject(BaseModel):
    project: str
    addresses_gap: str = ""
    estimated_hours: int = 0


class Strategy(BaseModel):
    phases: List[Phase] = Field(default_factory=list)
    priority_stack: List[str] = Field(default_factory=list)
    skip_list: List[str] = Field(default_factory=list)
    portfolio_projects: List[PortfolioProject] = Field(default_factory=list)
    weekly_hours_needed: int = 0
    ready_by_date: str = ""


# ── Job Result Model ────────────────────────────────────────────────────────

class JobResult(BaseModel):
    title: str
    company: Optional[str] = None
    location: Optional[str] = None
    description: Optional[str] = None
    url: Optional[str] = None
    date_posted: Optional[str] = None
    salary_min: Optional[float] = None
    salary_max: Optional[float] = None
    source: Optional[str] = None


# ── Full Analyze Response ───────────────────────────────────────────────────

class AnalyzeResponse(BaseModel):
    profiler_result: ProfilerResult
    gap_analysis: GapAnalysis
    strategy: Strategy
    real_jds_used: List[JobResult] = Field(default_factory=list)


# ── Chat Response ───────────────────────────────────────────────────────────

class ChatResponse(BaseModel):
    response: str
    updated_readiness_score: Optional[int] = None
    updated_plan: Optional[Strategy] = None


# ── Resume Upload Models ───────────────────────────────────────────────────

class ResumeEvalSection(BaseModel):
    name: str
    status: str = ""  # good, warning, missing
    feedback: str = ""


class ResumeEvalIssue(BaseModel):
    severity: str = ""  # critical, warning, info
    text: str = ""


class ResumeEvalResult(BaseModel):
    ats_score: int = 0
    format_score: int = 0
    content_score: int = 0
    overall_score: int = 0
    sections: List[ResumeEvalSection] = Field(default_factory=list)
    issues: List[ResumeEvalIssue] = Field(default_factory=list)
    suggestions: List[str] = Field(default_factory=list)
    missing_keywords: List[str] = Field(default_factory=list)
    summary: str = ""


# ── News Models ────────────────────────────────────────────────────────────

class NewsArticle(BaseModel):
    id: str = ""
    title: str
    source: str = ""
    url: str = ""
    published: str = ""
    summary: str = ""
    category: str = ""
    image: str = ""
    saved: bool = False


class NewsResponse(BaseModel):
    trending: List[NewsArticle] = Field(default_factory=list)
    target_role: List[NewsArticle] = Field(default_factory=list)
    current_role: List[NewsArticle] = Field(default_factory=list)
    skills: List[NewsArticle] = Field(default_factory=list)


# ── Feedback Models ────────────────────────────────────────────────────

class FeedbackRequest(BaseModel):
    analysis_id: str = ""  # Optional identifier for the analysis session
    target_role: str = ""
    feedback_type: str = ""  # "rating", "correction", "suggestion"
    rating: Optional[int] = None  # 1-5
    comment: str = ""
    section: str = ""  # "profiler", "gap_analyst", "strategist", "overall"
    corrections: Optional[Dict[str, Any]] = None  # e.g., {"skill": "Python", "correct_level": "expert"}
