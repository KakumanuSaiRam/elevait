import React, { useState, useCallback, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sun, Moon, ArrowLeft, Sparkles, Newspaper, FileCheck, Target, MapPin,
  ChevronDown, User, BarChart3, Map, MessageSquare, Briefcase, BookOpen,
  ExternalLink, Clock, Compass, Shield,
} from 'lucide-react'
import { useTheme } from './context/ThemeContext'
import LandingInput from './components/LandingInput'
import AgentPipeline from './components/AgentPipeline'
import ProfilerCard from './components/ProfilerCard'
import GapAnalystCard from './components/GapAnalystCard'
import StrategistCard from './components/StrategistCard'
import JobPostings from './components/JobPostings'
import ChatInterface from './components/ChatInterface'
import ExportButton from './components/ExportButton'
import NewsTab from './components/NewsTab'
import ResumeReviewTab from './components/ResumeReviewTab'
import ReadinessScore from './components/ReadinessScore'

/* -- Stagger animation variants ----------------------------------------- */
const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.15, delayChildren: 0.1 },
  },
}

const staggerItem = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 260, damping: 24 },
  },
}

/* -- Tab definitions (pre-analysis only) -------------------------------- */
const TABS = [
  { id: 'analyze', label: 'Analyze', Icon: Sparkles },
  { id: 'news', label: 'News', Icon: Newspaper },
  { id: 'resume-review', label: 'Resume Review', Icon: FileCheck },
]

/* -- Scroll nav section definitions ------------------------------------- */
const SCROLL_SECTIONS = [
  { id: 'skills', label: 'Skills', icon: User },
  { id: 'gaps', label: 'Gaps', icon: BarChart3 },
  { id: 'strategy', label: 'Strategy', icon: Compass },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'postings', label: 'Jobs', icon: Briefcase },
]

/* == HeroVerdict Component ============================================== */
function HeroVerdict({ results, targetRole }) {
  const score = results.gap_analysis?.readiness_score || 0
  const matched = results.gap_analysis?.matched_skills || []
  const gaps = results.gap_analysis?.gaps || []

  const verdict = score >= 75 ? 'Strong fit' : score >= 50 ? 'Good foundation' : 'Significant gaps to address'
  const action = gaps.length > 0
    ? `${gaps.length} gap${gaps.length > 1 ? 's' : ''} to close for interview readiness`
    : 'You match the core requirements'

  return (
    <div className="glass-card rounded-3xl p-8 sm:p-10">
      <div className="flex flex-col lg:flex-row items-center gap-8">
        {/* Large readiness score */}
        <div className="flex-shrink-0">
          <ReadinessScore score={score} />
        </div>

        {/* Verdict text */}
        <div className="flex-1 text-center lg:text-left">
          <h2 className="text-2xl sm:text-3xl font-bold text-content-primary dark:text-content-inverse mb-2">
            You're <span className="text-gradient">{score}% ready</span> for {targetRole}
          </h2>
          <p className="text-lg text-content-secondary dark:text-gray-300 mb-6">
            {verdict} — {action}
          </p>

          {/* Top matches and gaps (concise: top 3 each) */}
          <div className="space-y-3">
            {matched.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Matches:</span>
                {matched.slice(0, 3).map((s, i) => (
                  <span key={i} className="badge-green text-xs">{typeof s === 'string' ? s : s.name}</span>
                ))}
                {matched.length > 3 && <span className="text-xs text-content-tertiary">+{matched.length - 3} more</span>}
              </div>
            )}
            {gaps.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-red-700 dark:text-red-400">Gaps:</span>
                {gaps.slice(0, 3).map((g, i) => (
                  <span key={i} className="badge-red text-xs">{g.skill}</span>
                ))}
                {gaps.length > 3 && <span className="text-xs text-content-tertiary">+{gaps.length - 3} more</span>}
              </div>
            )}
          </div>

          {/* Credibility line (formula removed — available in detailed breakdown) */}
          <p className="text-xs text-content-tertiary dark:text-gray-500 mt-4 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            Score computed deterministically from {results.real_jds_used?.length || 0} real job postings
            {results.gap_analysis?.confidence_band && ` · Confidence: \u00b1${results.gap_analysis.confidence_band} pts`}
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex flex-col gap-2 flex-shrink-0">
          <ExportButton results={results} targetRole={targetRole} />
        </div>
      </div>
    </div>
  )
}

/* == ScrollNav Component ================================================ */
function ScrollNav({ sections, activeSection, onExpandSection }) {
  const handleClick = (id) => {
    // Expand the section first if it's collapsed
    if (onExpandSection) onExpandSection(id)
    // Wait a tick for the section to expand, then scroll
    setTimeout(() => {
      const el = document.getElementById(id)
      if (el) {
        const headerOffset = 120 // header + scroll nav height
        const y = el.getBoundingClientRect().top + window.scrollY - headerOffset
        window.scrollTo({ top: y, behavior: 'smooth' })
      }
    }, 50)
  }

  return (
    <div className="sticky top-[57px] z-40 glass-header py-2">
      <div className="w-full px-4 sm:px-8 flex items-center gap-1 overflow-x-auto scrollbar-hide">
        {sections.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => handleClick(id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all duration-200 ${
              activeSection === id
                ? 'bg-primary-600 text-white shadow-md'
                : 'text-content-secondary dark:text-gray-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/* == Collapsible Section Component ====================================== */
function Section({ id, title, icon: Icon, iconBg, defaultOpen = true, children, badge, forceOpen }) {
  const [isOpen, setIsOpen] = useState(defaultOpen)

  // Allow parent to force-open this section (e.g. when scroll nav is clicked)
  useEffect(() => {
    if (forceOpen) setIsOpen(true)
  }, [forceOpen])
  return (
    <section id={id} className="scroll-mt-28">
      <div className="glass-card rounded-2xl overflow-hidden">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="w-full px-6 py-5 flex items-center gap-3.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
          aria-expanded={isOpen}
          aria-controls={`section-${id}`}
        >
          <div className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center`}>
            <Icon className="w-5 h-5" />
          </div>
          <span className="text-lg font-bold text-content-primary dark:text-content-inverse flex-1 text-left">{title}</span>
          {badge}
          <ChevronDown className={`w-5 h-5 text-content-tertiary transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              id={`section-${id}`}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="overflow-hidden"
            >
              <div className="px-6 pb-6 pt-1">{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

/* == Inline News Card (simplified for results dashboard) ================ */
function InlineNewsCard({ article }) {
  const title = article.title || 'Untitled'
  const summary = article.summary || article.description || ''
  const source = article.source || ''
  const url = article.url || article.link || '#'
  const published = article.published_at || article.date || ''

  const timeAgo = (dateString) => {
    if (!dateString) return ''
    try {
      const date = new Date(dateString)
      if (isNaN(date.getTime())) return ''
      const now = new Date()
      const diffMs = now - date
      const diffMins = Math.floor(diffMs / 60000)
      if (diffMins < 1) return 'Just now'
      if (diffMins < 60) return `${diffMins}m ago`
      const diffHours = Math.floor(diffMins / 60)
      if (diffHours < 24) return `${diffHours}h ago`
      const diffDays = Math.floor(diffHours / 24)
      if (diffDays < 7) return `${diffDays}d ago`
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    } catch {
      return ''
    }
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="glass-subtle rounded-xl p-4 block group hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
    >
      <div className="flex items-center gap-2 mb-2">
        {source && <span className="text-[11px] font-medium text-content-tertiary truncate">{source}</span>}
        {published && (
          <span className="flex items-center gap-1 text-[11px] text-content-tertiary flex-shrink-0">
            <Clock className="w-3 h-3" />
            {timeAgo(published)}
          </span>
        )}
      </div>
      <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse leading-snug mb-1.5 line-clamp-2 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
        {title}
      </h4>
      {summary && (
        <p className="text-xs text-content-secondary leading-relaxed line-clamp-2">{summary}</p>
      )}
      <div className="flex items-center gap-1 mt-2 text-primary-600 dark:text-primary-400">
        <span className="text-[11px] font-medium">Read more</span>
        <ExternalLink className="w-3 h-3" />
      </div>
    </a>
  )
}

/* == Floating Chat FAB ================================================== */
function ChatFAB({ chatMessages, setChatMessages, targetRole, results }) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      {/* Chat FAB button */}
      {!isOpen && (
        <motion.button
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0, opacity: 0 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsOpen(true)}
          className="w-14 h-14 rounded-full bg-gradient-ai shadow-glow-blue flex items-center justify-center relative"
          aria-label="Open chat"
        >
          <MessageSquare className="w-6 h-6 text-white" />
          {chatMessages.length > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {chatMessages.length}
            </span>
          )}
        </motion.button>
      )}

      {/* Chat panel (floating) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="fixed bottom-6 right-6 w-[380px] max-w-[calc(100vw-2rem)] z-50"
          >
            <div className="glass-card rounded-2xl shadow-2xl overflow-hidden border border-black/[0.08] dark:border-white/[0.08]">
              {/* Chat header with close */}
              <div className="px-4 py-3 flex items-center gap-3 border-b border-black/[0.06] dark:border-white/[0.08]">
                <div className="w-8 h-8 rounded-full bg-gradient-ai flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-content-primary dark:text-content-inverse">Career AI Chat</h3>
                  <p className="text-[10px] text-content-tertiary">Ask about your analysis</p>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-content-tertiary hover:text-content-primary hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
                  aria-label="Close chat"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>

              {/* Embed ChatInterface */}
              <ChatInterface
                messages={chatMessages}
                setMessages={setChatMessages}
                context={{ targetRole, results }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/* == Main App =========================================================== */
export default function App() {
  const { theme, toggleTheme } = useTheme()

  /* Existing state */
  const [step, setStep] = useState('landing') // landing | analyzing | results
  const [resumeText, setResumeText] = useState('')
  const [targetRole, setTargetRole] = useState('')
  const [targetJd, setTargetJd] = useState('')
  const [location, setLocation] = useState('')
  const [quickProfile, setQuickProfile] = useState(null)
  const [results, setResults] = useState(null)
  const [chatMessages, setChatMessages] = useState([])
  const [agentStatuses, setAgentStatuses] = useState({
    profiler: 'waiting',
    gap_analyst: 'waiting',
    strategist: 'waiting',
  })
  const [error, setError] = useState(null)
  const [nodeMessages, setNodeMessages] = useState([])

  /* Tab state (pre-analysis only) */
  const [activeTab, setActiveTab] = useState('analyze')
  const [newsData, setNewsData] = useState(null)
  const [savedArticles, setSavedArticles] = useState([])
  const [resumeEval, setResumeEval] = useState(null)
  const [uploadedFileName, setUploadedFileName] = useState('')

  /* Feedback state */
  const [feedbackRating, setFeedbackRating] = useState(0)
  const [feedbackComment, setFeedbackComment] = useState('')
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false)

  const handleFeedback = (rating) => setFeedbackRating(rating)

  const submitFeedback = async () => {
    try {
      await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_role: targetRole,
          feedback_type: 'rating',
          rating: feedbackRating,
          comment: feedbackComment,
          section: 'overall',
        }),
      })
      setFeedbackSubmitted(true)
    } catch {}
  }

  /* New state for journey dashboard */
  const [activeSection, setActiveSection] = useState('skills')
  const [forcedOpenSection, setForcedOpenSection] = useState(null)

  const handleExpandSection = (sectionId) => {
    setForcedOpenSection(sectionId)
    // Reset after a tick so it can be re-triggered
    setTimeout(() => setForcedOpenSection(null), 200)
  }
  const [inlineNews, setInlineNews] = useState([])
  const [savedAnalysis, setSavedAnalysis] = useState(null)

  /* AbortController ref for cancelling analysis */
  const abortRef = useRef(null)

  /* -- localStorage persistence ----------------------------------------- */
  // Save results to localStorage
  useEffect(() => {
    if (results) {
      try {
        localStorage.setItem('elevait-last-results', JSON.stringify({
          results,
          targetRole,
          resumeText: resumeText?.substring(0, 500),
        }))
      } catch {}
    }
  }, [results, targetRole, resumeText])

  // On mount, check for saved results
  useEffect(() => {
    try {
      const saved = localStorage.getItem('elevait-last-results')
      if (saved) {
        const { results: r, targetRole: tr } = JSON.parse(saved)
        if (r && tr) {
          setSavedAnalysis({ results: r, targetRole: tr })
        }
      }
    } catch {}
  }, [])

  /* -- Fetch inline news when results load ------------------------------ */
  useEffect(() => {
    if (results && targetRole) {
      fetch(`/api/news?target_role=${encodeURIComponent(targetRole)}`)
        .then(r => r.json())
        .then(data => {
          const all = [...(data.target_role || []), ...(data.trending || [])].slice(0, 4)
          setInlineNews(all)
        })
        .catch(() => {})
    }
  }, [results, targetRole])

  /* -- IntersectionObserver for scroll nav ------------------------------ */
  useEffect(() => {
    if (step !== 'results') return
    const sectionIds = ['skills', 'gaps', 'strategy', 'news', 'postings']
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) setActiveSection(entry.target.id)
        })
      },
      { rootMargin: '-100px 0px -60% 0px', threshold: 0.1 }
    )

    // Small delay to let sections render
    const timer = setTimeout(() => {
      sectionIds.forEach(id => {
        const el = document.getElementById(id)
        if (el) observer.observe(el)
      })
    }, 500)

    return () => { clearTimeout(timer); observer.disconnect() }
  }, [step])

  /* -- Cancel analysis handler ------------------------------------------ */
  const handleCancelAnalysis = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
    setStep('landing')
    setError(null)
    setAgentStatuses({
      profiler: 'waiting',
      gap_analyst: 'waiting',
      strategist: 'waiting',
    })
  }, [])

  /* -- Analysis handler ------------------------------------------------- */
  const handleAnalyze = useCallback(async ({ resumeText: rt, targetRole: tr, location: loc, quickProfile: qp, targetJd: tjd }) => {
    setResumeText(rt || '')
    setTargetRole(tr)
    setLocation(loc || '')
    setQuickProfile(qp || null)
    setTargetJd(tjd || '')
    setStep('analyzing')
    setError(null)
    setResults(null)
    setChatMessages([])
    setInlineNews([])
    setNodeMessages([])
    setFeedbackRating(0)
    setFeedbackComment('')
    setFeedbackSubmitted(false)

    // Create a new AbortController for this request
    const controller = new AbortController()
    abortRef.current = controller

    setAgentStatuses({
      profiler: 'running',
      gap_analyst: 'waiting',
      strategist: 'waiting',
    })

    try {
      const body = { target_role: tr }
      if (qp) body.quick_profile = qp
      else body.resume_text = rt
      if (loc) body.target_location = loc
      if (tjd) body.target_jd = tjd

      // Use SSE streaming endpoint
      const response = await fetch('/api/analyze-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      })

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.detail || `Analysis failed (${response.status})`)
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || '' // Keep incomplete line in buffer

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const event = JSON.parse(line.slice(6))

              // Update agent statuses based on real node completion
              const agent = event.agent
              if (agent === 'profiler' && event.node !== 'profiler_validator') {
                setAgentStatuses(prev => ({ ...prev, profiler: 'running' }))
              }
              if (event.profiler_result) {
                setAgentStatuses(prev => ({ ...prev, profiler: 'done', gap_analyst: 'running' }))
              }
              if (event.gap_analysis) {
                setAgentStatuses(prev => ({ ...prev, gap_analyst: 'done', strategist: 'running' }))
              }
              if (event.strategy) {
                setAgentStatuses(prev => ({ ...prev, strategist: 'done' }))
              }

              // Update node messages for the pipeline display
              if (event.message) {
                setNodeMessages(prev => [...prev, {
                  node: event.agent || event.node,
                  message: event.message,
                  tools_used: event.tools_used || [],
                  confidence: event.confidence,
                }])
              }

              // Final results
              if (event.complete) {
                const finalResults = {
                  profiler_result: event.profiler_result,
                  gap_analysis: event.gap_analysis,
                  strategy: event.strategy,
                  real_jds_used: event.real_jds_used || [],
                  judge_evaluation: event.judge_evaluation || null,
                }

                setAgentStatuses({ profiler: 'done', gap_analyst: 'done', strategist: 'done' })

                setTimeout(() => {
                  setResults(finalResults)
                  setStep('results')
                }, 500)
              }
            } catch (parseErr) {
              // Skip malformed SSE lines
              console.warn('SSE parse error:', parseErr)
            }
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') return
      console.error('Analysis error:', err)
      setError(err.message || 'Something went wrong.')
      setStep('landing')
    }
  }, [])

  /* -- Gap update handler (trust layer: user control) ------------------- */
  const handleMarkGap = useCallback(async (skillName, action) => {
    if (!results?.gap_analysis) return

    try {
      const response = await fetch('/api/update-gap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          skill_name: skillName,
          matched_skills: results.gap_analysis.matched_skills || [],
          gaps: results.gap_analysis.gaps || [],
          profiler_result: results.profiler_result,
          jd_count: results.real_jds_used?.length || 0,
        }),
      })

      if (!response.ok) throw new Error('Update failed')
      const updated = await response.json()

      // Update results with new score — instant, no reload
      setResults(prev => ({
        ...prev,
        gap_analysis: {
          ...prev.gap_analysis,
          matched_skills: updated.matched_skills,
          gaps: updated.gaps,
          readiness_score: updated.readiness_score,
          score_breakdown: updated.score_breakdown,
          score_explanation: updated.score_explanation,
          confidence_band: updated.confidence_band,
        },
      }))

      // Also update localStorage
      localStorage.setItem('elevait-last-results', JSON.stringify({
        results: { ...results, gap_analysis: { ...results.gap_analysis, ...updated } },
        targetRole,
        resumeText: resumeText?.substring(0, 500),
      }))
    } catch (err) {
      console.error('Gap update failed:', err)
    }
  }, [results, targetRole, resumeText])

  /* -- Back to landing -------------------------------------------------- */
  const handleBackToLanding = () => {
    setStep('landing')
    setResults(null)
    setError(null)
    setActiveTab('analyze')
    setInlineNews([])
    setActiveSection('skills')
  }

  /* -- Restore saved analysis ------------------------------------------- */
  const handleRestoreSaved = () => {
    if (savedAnalysis) {
      setResults(savedAnalysis.results)
      setTargetRole(savedAnalysis.targetRole)
      setStep('results')
      setSavedAnalysis(null)
    }
  }

  const handleDismissSaved = () => {
    localStorage.removeItem('elevait-last-results')
    setSavedAnalysis(null)
  }

  /* -- Determine visibility --------------------------------------------- */
  const showTabs = step === 'landing'
  const showBackButton = step === 'results'

  /* -- Compute visible scroll sections based on available data ----------- */
  const visibleSections = SCROLL_SECTIONS.filter(s => {
    if (s.id === 'postings') return results?.real_jds_used?.length > 0
    return true
  })

  /* -- Render ----------------------------------------------------------- */
  return (
    <div className="min-h-screen bg-mesh relative">

      {/* === Sticky Glass Header ========================================= */}
      <header className="glass-header sticky top-0 z-50">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">

          {/* Left: Logo */}
          <div
            className="flex items-center gap-2.5 cursor-pointer select-none flex-shrink-0"
            onClick={() => { handleBackToLanding(); setActiveTab('analyze'); }}
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-ai flex items-center justify-center shadow-glow-blue">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-none">
                <span className="text-content-primary dark:text-content-inverse">Elev</span>
                <span className="text-gradient-ai">ai</span>
                <span className="text-content-primary dark:text-content-inverse">t</span>
              </h1>
              <p className="text-[9px] font-medium text-content-tertiary tracking-widest uppercase">
                Elevate your career with AI
              </p>
            </div>
          </div>

          {/* Center: Tab navigation (only before analysis) */}
          {showTabs && (
            <nav className="hidden md:flex items-center gap-1 ml-8">
              {TABS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`
                    flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium
                    transition-all duration-200
                    ${activeTab === id
                      ? 'bg-primary-50 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400 font-semibold border border-primary-200 dark:border-primary-500/25'
                      : 'text-content-secondary dark:text-gray-400 hover:text-content-primary dark:hover:text-gray-200 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                    }
                  `}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </nav>
          )}

          {/* Center: Back to Start button (after analysis) */}
          {showBackButton && (
            <button
              onClick={handleBackToLanding}
              className="hidden md:flex items-center gap-2 ml-8 px-4 py-2 rounded-full text-sm font-medium
                         text-content-secondary dark:text-gray-400 hover:text-content-primary dark:hover:text-gray-200
                         hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-all duration-200"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Start
            </button>
          )}

          {/* Flexible spacer */}
          <div className="flex-1" />

          {/* Right: actions */}
          <div className="flex items-center gap-2">

            {/* Theme toggle */}
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={toggleTheme}
              className="relative w-9 h-9 rounded-xl flex items-center justify-center
                         bg-surface-tertiary dark:bg-dark-tertiary
                         hover:bg-surface-border dark:hover:bg-dark-border-subtle
                         transition-colors duration-200"
              aria-label="Toggle theme"
            >
              <AnimatePresence mode="wait" initial={false}>
                {theme === 'light' ? (
                  <motion.span
                    key="sun"
                    initial={{ rotate: -90, opacity: 0, scale: 0.5 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 90, opacity: 0, scale: 0.5 }}
                    transition={{ duration: 0.25 }}
                    className="absolute"
                  >
                    <Sun className="w-[18px] h-[18px] text-amber-500" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="moon"
                    initial={{ rotate: 90, opacity: 0, scale: 0.5 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: -90, opacity: 0, scale: 0.5 }}
                    transition={{ duration: 0.25 }}
                    className="absolute"
                  >
                    <Moon className="w-[18px] h-[18px] text-primary-300" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            {/* User avatar */}
            <div
              className="w-9 h-9 rounded-full bg-gradient-ai flex items-center justify-center
                         shadow-glow-blue cursor-default select-none"
              title="Sairam Kakumanu"
            >
              <span className="text-xs font-bold text-white leading-none">SK</span>
            </div>
          </div>
        </div>

        {/* Mobile tab navigation (only before analysis) */}
        {showTabs && (
          <div className="md:hidden border-t border-surface-border/50 dark:border-dark-border-subtle/50">
            <nav className="flex items-center gap-1 px-4 py-2 overflow-x-auto scrollbar-hide">
              {TABS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`
                    flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium
                    whitespace-nowrap transition-all duration-200 flex-shrink-0
                    ${activeTab === id
                      ? 'bg-primary-50 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400 font-semibold border border-primary-200 dark:border-primary-500/25'
                      : 'text-content-secondary dark:text-gray-400 hover:text-content-primary dark:hover:text-gray-200 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                    }
                  `}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </nav>
          </div>
        )}

        {/* Mobile back button (in results) */}
        {showBackButton && (
          <div className="md:hidden border-t border-surface-border/50 dark:border-dark-border-subtle/50">
            <div className="px-4 py-2">
              <button
                onClick={handleBackToLanding}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-full text-sm font-medium
                           text-content-secondary dark:text-gray-400 hover:text-content-primary dark:hover:text-gray-200
                           hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-all duration-200"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Start
              </button>
            </div>
          </div>
        )}
      </header>

      {/* === Main Content ================================================ */}
      <main className="relative z-10">

        {/* ── Pre-analysis: Tab content ── */}
        {step === 'landing' && (
          <>
            {/* Analyze Tab */}
            {activeTab === 'analyze' && (
              <AnimatePresence mode="wait">
                <motion.div
                  key="landing"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.3 }}
                >
                  {/* Saved analysis banner */}
                  {savedAnalysis && (
                    <div className="w-full px-4 sm:px-6 lg:px-8 pt-4">
                      <div className="glass-card rounded-2xl p-4 mb-2 flex items-center gap-4 max-w-2xl mx-auto">
                        <div className="flex-1">
                          <p className="text-sm font-medium text-content-primary dark:text-content-inverse">Continue where you left off?</p>
                          <p className="text-xs text-content-secondary">Last analysis: {savedAnalysis.targetRole}</p>
                        </div>
                        <button
                          onClick={handleRestoreSaved}
                          className="btn-primary text-sm px-4 py-2"
                        >
                          Resume
                        </button>
                        <button
                          onClick={handleDismissSaved}
                          className="text-content-tertiary hover:text-content-secondary text-xs"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  )}

                  <LandingInput
                    onAnalyze={handleAnalyze}
                    error={error}
                    onClearError={() => setError(null)}
                    sharedResumeText={resumeText}
                    sharedTargetRole={targetRole}
                  />
                </motion.div>
              </AnimatePresence>
            )}

            {/* News Tab */}
            {activeTab === 'news' && (
              <NewsTab targetRole={targetRole} currentRole={quickProfile?.current_role || ''} />
            )}

            {/* Resume Review Tab */}
            {activeTab === 'resume-review' && (
              <ResumeReviewTab
                sharedResumeText={resumeText}
                sharedTargetRole={targetRole}
              />
            )}
          </>
        )}

        {/* ── Analyzing: Pipeline ── */}
        {step === 'analyzing' && (
          <AnimatePresence mode="wait">
            <motion.div
              key="analyzing"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
              className="max-w-3xl mx-auto px-4 py-20"
            >
              <AgentPipeline statuses={agentStatuses} targetRole={targetRole} onCancel={handleCancelAnalysis} nodeMessages={nodeMessages} />
            </motion.div>
          </AnimatePresence>
        )}

        {/* ── Results: Unified Journey Dashboard ── */}
        {step === 'results' && results && (
          <>
            {/* Sticky scroll navigation */}
            <ScrollNav sections={visibleSections} activeSection={activeSection} onExpandSection={handleExpandSection} />

            <motion.div
              key="results"
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
            >
              <div className="w-full px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto py-6 space-y-8 pb-32">

                {/* Hero Verdict Card */}
                <motion.div variants={staggerItem}>
                  <HeroVerdict results={results} targetRole={targetRole} />

                  {/* Quality badge from judge evaluation */}
                  {results.judge_evaluation && (
                    <div className="flex items-center gap-2 justify-center mt-4">
                      <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${
                        results.judge_evaluation.overall_score >= 80
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400'
                      }`}>
                        <Shield className="w-3.5 h-3.5" />
                        Quality verified: {results.judge_evaluation.overall_score}/100
                      </div>
                    </div>
                  )}
                </motion.div>

                {/* Section: Your Skills */}
                <motion.div variants={staggerItem}>
                  <Section
                    id="skills"
                    title="Your Skills"
                    icon={User}
                    iconBg="bg-primary-100 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400"
                    defaultOpen={false}
                    forceOpen={forcedOpenSection === 'skills'}
                    badge={
                      results.profiler_result?.skills?.length > 0 ? (
                        <span className="badge-blue text-[10px]">{results.profiler_result.skills.length} skills</span>
                      ) : null
                    }
                  >
                    <ProfilerCard data={results.profiler_result} />
                  </Section>
                </motion.div>

                {/* Section: Gap Analysis */}
                <motion.div variants={staggerItem}>
                  <Section
                    id="gaps"
                    title="Gap Analysis"
                    icon={BarChart3}
                    iconBg="bg-cyan-100 dark:bg-cyan-500/15 text-cyan-600 dark:text-cyan-400"
                    defaultOpen={true}
                    forceOpen={forcedOpenSection === 'gaps'}
                    badge={
                      results.gap_analysis?.gaps?.length > 0 ? (
                        <span className="badge-orange text-[10px]">{results.gap_analysis.gaps.length} gaps</span>
                      ) : null
                    }
                  >
                    <GapAnalystCard data={results.gap_analysis} realJds={results.real_jds_used} onMarkGap={handleMarkGap} />
                  </Section>
                </motion.div>

                {/* Section: Your Roadmap */}
                <motion.div variants={staggerItem}>
                  <Section
                    id="strategy"
                    title="Your Roadmap"
                    icon={Compass}
                    iconBg="bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    defaultOpen={false}
                    forceOpen={forcedOpenSection === 'strategy'}
                    badge={
                      results.strategy?.phases?.length > 0 ? (
                        <span className="badge-green text-[10px]">{results.strategy.phases.length} phases</span>
                      ) : null
                    }
                  >
                    <StrategistCard data={results.strategy} />
                  </Section>
                </motion.div>

                {/* Section: Relevant Reading (inline news) */}
                <motion.div variants={staggerItem}>
                  <Section
                    id="news"
                    title="Relevant Reading"
                    icon={BookOpen}
                    iconBg="bg-violet-100 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400"
                    defaultOpen={false}
                    forceOpen={forcedOpenSection === 'news'}
                    badge={
                      inlineNews.length > 0 ? (
                        <span className="badge-blue text-[10px]">{inlineNews.length} articles</span>
                      ) : null
                    }
                  >
                    {inlineNews.length > 0 ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {inlineNews.map((article, i) => (
                            <InlineNewsCard key={article.id || i} article={article} />
                          ))}
                        </div>
                        <button
                          onClick={() => { setStep('landing'); setActiveTab('news'); }}
                          className="flex items-center gap-1.5 text-sm font-medium text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 transition-colors"
                        >
                          See all news
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center py-8 text-center">
                        <Newspaper className="w-8 h-8 text-content-tertiary opacity-40 mb-2" />
                        <p className="text-sm text-content-tertiary">Loading relevant articles...</p>
                      </div>
                    )}
                  </Section>
                </motion.div>

                {/* Section: Job Postings */}
                {results.real_jds_used && results.real_jds_used.length > 0 && (
                  <motion.div variants={staggerItem}>
                    <Section
                      id="postings"
                      title="Job Postings"
                      icon={Briefcase}
                      iconBg="bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      defaultOpen={false}
                      forceOpen={forcedOpenSection === 'postings'}
                      badge={
                        <span className="badge-blue text-[10px]">{results.real_jds_used.length} jobs</span>
                      }
                    >
                      <JobPostings postings={results.real_jds_used} />
                    </Section>
                  </motion.div>
                )}

                {/* Feedback Section */}
                <motion.div variants={staggerItem}>
                  <div className="glass-card rounded-2xl p-6 text-center">
                    <h3 className="text-base font-semibold text-content-primary dark:text-content-inverse mb-2">
                      How helpful was this analysis?
                    </h3>
                    <p className="text-sm text-content-secondary dark:text-gray-400 mb-4">
                      Your feedback helps us improve. All responses are anonymous.
                    </p>
                    <div className="flex items-center justify-center gap-2 mb-4">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button
                          key={star}
                          onClick={() => handleFeedback(star)}
                          className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg transition-all ${
                            feedbackRating >= star
                              ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-500'
                              : 'bg-gray-50 dark:bg-white/[0.04] text-gray-300 dark:text-gray-600 hover:text-amber-400'
                          }`}
                        >
                          &#9733;
                        </button>
                      ))}
                    </div>
                    {feedbackRating > 0 && (
                      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                        <textarea
                          value={feedbackComment}
                          onChange={(e) => setFeedbackComment(e.target.value)}
                          placeholder="Any specific feedback? (optional)"
                          className="input-glass w-full max-w-md mx-auto text-sm mb-3 min-h-[60px]"
                          rows={2}
                        />
                        <button
                          onClick={submitFeedback}
                          disabled={feedbackSubmitted}
                          className={`btn-primary text-sm px-6 py-2 ${feedbackSubmitted ? 'opacity-50' : ''}`}
                        >
                          {feedbackSubmitted ? 'Thank you!' : 'Submit Feedback'}
                        </button>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              </div>
            </motion.div>

            {/* Floating Chat FAB - bottom right */}
            <div className="fixed bottom-6 right-6 z-50">
              <ChatFAB
                chatMessages={chatMessages}
                setChatMessages={setChatMessages}
                targetRole={targetRole}
                results={results}
              />
            </div>
          </>
        )}
      </main>
    </div>
  )
}
