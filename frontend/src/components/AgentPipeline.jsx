import { useState, useEffect, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  User, Target, Map, Check, Loader2, XCircle, Clock,
  Sparkles, Briefcase, BookOpen, Lightbulb,
} from 'lucide-react'

/* ── Agent config ───────────────────────────────────────────────── */

const agents = [
  {
    id: 'profiler',
    name: 'Skill Profiler',
    icon: User,
    step: 1,
    weight: 30, // % of total progress
    descriptions: {
      waiting: 'Will extract your skill profile',
      running: 'Reading your resume and identifying skills...',
      done: 'Profile complete',
    },
  },
  {
    id: 'gap_analyst',
    name: 'Gap Analyst',
    icon: Target,
    step: 2,
    weight: 40,
    descriptions: {
      waiting: 'Will compare against real job postings',
      running: 'Scraping job listings and analyzing gaps...',
      done: 'Gap analysis complete',
    },
  },
  {
    id: 'strategist',
    name: 'Strategist',
    icon: Map,
    step: 3,
    weight: 30,
    descriptions: {
      waiting: 'Will create your personalized roadmap',
      running: 'Building your action plan...',
      done: 'Strategy ready',
    },
  },
]

/* ── Rotating tips shown during analysis ────────────────────────── */

const TIPS = [
  { icon: Lightbulb, text: 'Tip: Tailor your resume keywords to match each job description for better ATS scores.' },
  { icon: Sparkles, text: 'Our agents analyze real job postings — not generic data — for accurate gap detection.' },
  { icon: Briefcase, text: 'Tip: Focus on your top 3 skill gaps first. Closing them gets you 80% of the way there.' },
  { icon: BookOpen, text: 'Tip: Portfolio projects that address specific gaps are the fastest way to demonstrate competence.' },
  { icon: Lightbulb, text: 'Tip: Target roles at companies that value your transferable skills for a smoother transition.' },
  { icon: Sparkles, text: 'Each analysis is unique — grounded in current market data and your specific profile.' },
]

/* ── Determinate progress bar ───────────────────────────────────── */

function ProgressBar({ percent }) {
  return (
    <div className="w-full h-2 bg-gray-100 dark:bg-white/[0.06] rounded-full overflow-hidden">
      <motion.div
        className="h-full rounded-full bg-gradient-to-r from-primary-500 via-blue-400 to-primary-600"
        initial={{ width: '2%' }}
        animate={{ width: `${Math.max(2, percent)}%` }}
        transition={{ duration: 0.8, ease: [0.25, 0.46, 0.45, 0.94] }}
      />
    </div>
  )
}

/* ── Elapsed time + ETA ─────────────────────────────────────────── */

function TimeDisplay({ elapsed, estimatedTotal }) {
  const remaining = Math.max(0, estimatedTotal - elapsed)
  const minutes = Math.floor(remaining / 60)
  const seconds = remaining % 60

  return (
    <div className="flex items-center gap-4 text-xs text-content-tertiary dark:text-gray-500">
      <span className="flex items-center gap-1.5">
        <Clock className="w-3.5 h-3.5" />
        {elapsed}s elapsed
      </span>
      {remaining > 0 && (
        <span>
          ~{minutes > 0 ? `${minutes}m ` : ''}{seconds}s remaining
        </span>
      )}
    </div>
  )
}

/* ── Step indicator (horizontal) ────────────────────────────────── */

function StepIndicator({ currentStep, totalSteps }) {
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: totalSteps }, (_, i) => {
        const step = i + 1
        const isComplete = step < currentStep
        const isActive = step === currentStep
        return (
          <div key={step} className="flex items-center gap-1">
            {i > 0 && (
              <div className={`w-6 h-0.5 rounded-full transition-all duration-500 ${
                isComplete ? 'bg-emerald-400' : isActive ? 'bg-primary-400' : 'bg-gray-200 dark:bg-white/10'
              }`} />
            )}
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-500 ${
              isComplete
                ? 'bg-emerald-500 text-white'
                : isActive
                ? 'bg-primary-500 text-white shadow-md shadow-primary-500/30'
                : 'bg-gray-100 dark:bg-white/[0.06] text-content-tertiary'
            }`}>
              {isComplete ? <Check className="w-3 h-3" /> : step}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ── Rotating tip card ──────────────────────────────────────────── */

function RotatingTip() {
  const [tipIndex, setTipIndex] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => {
      setTipIndex(prev => (prev + 1) % TIPS.length)
    }, 6000)
    return () => clearInterval(interval)
  }, [])

  const tip = TIPS[tipIndex]
  const Icon = tip.icon

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={tipIndex}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.3 }}
        className="flex items-start gap-3 glass-subtle rounded-2xl p-4"
      >
        <Icon className="w-4 h-4 text-primary-500 dark:text-primary-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-content-secondary dark:text-gray-300 leading-relaxed">
          {tip.text}
        </p>
      </motion.div>
    </AnimatePresence>
  )
}

/* ── Agent card ─────────────────────────────────────────────────── */

function AgentCard({ agent, status, message, tools_used }) {
  const isRunning = status === 'running'
  const isDone = status === 'done'
  const isWaiting = status === 'waiting'

  const borderColor = isDone
    ? 'border-l-emerald-500'
    : isRunning
    ? 'border-l-primary-500'
    : 'border-l-transparent'

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: isWaiting ? 0.5 : 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className={`glass-card rounded-2xl p-4 border-l-[3px] ${borderColor} transition-all duration-500`}
    >
      <div className="flex items-center gap-3">
        {/* Icon */}
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors duration-500 ${
          isDone
            ? 'bg-emerald-50 dark:bg-emerald-500/10'
            : isRunning
            ? 'bg-primary-50 dark:bg-primary-500/10'
            : 'bg-gray-50 dark:bg-white/[0.04]'
        }`}>
          {isDone ? (
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400 }}>
              <Check className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
            </motion.div>
          ) : isRunning ? (
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}>
              <Loader2 className="w-4.5 h-4.5 text-primary-500" />
            </motion.div>
          ) : (
            <agent.icon className="w-4.5 h-4.5 text-content-tertiary" />
          )}
        </div>

        {/* Text */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className={`text-sm font-semibold transition-colors duration-300 ${
              isDone ? 'text-emerald-700 dark:text-emerald-400' :
              isRunning ? 'text-content-primary dark:text-content-inverse' :
              'text-content-tertiary'
            }`}>
              {agent.name}
            </span>
            {isDone && <span className="badge-green text-[10px] py-0.5">Complete</span>}
            {isRunning && (
              <motion.span
                animate={{ opacity: [1, 0.5, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="badge-blue text-[10px] py-0.5"
              >
                In Progress
              </motion.span>
            )}
          </div>
          <AnimatePresence mode="wait">
            <motion.p
              key={message}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className={`text-xs mt-0.5 ${
                isWaiting ? 'text-content-tertiary' : 'text-content-secondary dark:text-gray-300'
              }`}
            >
              {message}
            </motion.p>
          </AnimatePresence>

          {/* Tools used — shown when done or running */}
          {(status === 'done' || status === 'running') && tools_used && tools_used.length > 0 && (
            <div className="mt-2 space-y-1">
              {tools_used.map((tool, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="flex items-start gap-2 text-[11px]"
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-primary-400 mt-1.5 flex-shrink-0" />
                  <span className="text-content-secondary dark:text-gray-400">
                    <strong className="text-content-primary dark:text-gray-200">{tool.tool}</strong>
                    {' — '}{tool.description}
                  </span>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}

/* ── Main component ─────────────────────────────────────────────── */

export default function AgentPipeline({ statuses, targetRole, onCancel, nodeMessages }) {
  const [elapsed, setElapsed] = useState(0)
  const startRef = useRef(Date.now())

  // Timer
  useEffect(() => {
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000))
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  // Calculate determinate progress
  const { percent, currentStep, estimatedTotal } = useMemo(() => {
    let pct = 0
    let step = 1
    const profilerDone = statuses.profiler === 'done'
    const gapDone = statuses.gap_analyst === 'done'
    const stratDone = statuses.strategist === 'done'
    const profilerRunning = statuses.profiler === 'running'
    const gapRunning = statuses.gap_analyst === 'running'
    const stratRunning = statuses.strategist === 'running'

    if (stratDone) { pct = 100; step = 4 }
    else if (stratRunning) { pct = 72 + Math.min(elapsed * 0.8, 25); step = 3 }
    else if (gapDone) { pct = 70; step = 3 }
    else if (gapRunning) { pct = 32 + Math.min(elapsed * 0.6, 35); step = 2 }
    else if (profilerDone) { pct = 30; step = 2 }
    else if (profilerRunning) { pct = 3 + Math.min(elapsed * 1.5, 25); step = 1 }
    else { pct = 2; step = 1 }

    // Estimate: profiler ~10s, gap ~20s, strategy ~15s = ~45s total
    const est = 45
    return { percent: Math.min(pct, 99), currentStep: step, estimatedTotal: est }
  }, [statuses, elapsed])

  // Get display info for each agent (message + tools_used)
  const getAgentInfo = (agentId) => {
    const msgs = nodeMessages?.filter(m => m.node === agentId) || []
    const latest = msgs[msgs.length - 1]
    const status = statuses[agentId]
    const agent = agents.find(a => a.id === agentId)
    const defaultMessage = agent?.descriptions[status] || ''

    // Collect all tools from all messages for this agent
    const allTools = msgs.reduce((acc, m) => {
      if (m.tools_used && m.tools_used.length > 0) {
        m.tools_used.forEach(t => {
          if (!acc.find(existing => existing.tool === t.tool)) {
            acc.push(t)
          }
        })
      }
      return acc
    }, [])

    return {
      message: latest?.message || defaultMessage,
      tools_used: allTools,
    }
  }

  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 max-w-xl mx-auto">

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-8 w-full"
      >
        <h2 className="text-xl sm:text-2xl font-bold text-content-primary dark:text-content-inverse mb-1">
          Analyzing your fit for{' '}
          <span className="text-gradient">{targetRole}</span>
        </h2>
        <p className="text-sm text-content-secondary dark:text-gray-400 mb-5">
          Our AI agents are working through your profile step by step
        </p>

        {/* Progress percentage + bar */}
        <div className="mb-3 flex items-center justify-between">
          <StepIndicator currentStep={currentStep} totalSteps={3} />
          <span className="text-2xl font-bold text-primary-600 dark:text-primary-400 tabular-nums">
            {Math.round(percent)}%
          </span>
        </div>
        <ProgressBar percent={percent} />
        <div className="mt-2.5 flex justify-between">
          <TimeDisplay elapsed={elapsed} estimatedTotal={estimatedTotal} />
          <span className="text-[11px] text-content-tertiary">
            Step {Math.min(currentStep, 3)} of 3
          </span>
        </div>
      </motion.div>

      {/* Agent cards */}
      <div className="w-full space-y-3 mb-8">
        {agents.map((agent) => {
          const info = getAgentInfo(agent.id)
          return (
            <AgentCard
              key={agent.id}
              agent={agent}
              status={statuses[agent.id] || 'waiting'}
              message={info.message}
              tools_used={info.tools_used}
            />
          )
        })}
      </div>

      {/* Rotating tip */}
      <div className="w-full mb-6">
        <RotatingTip />
      </div>

      {/* Cancel */}
      {onCancel && (
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          onClick={onCancel}
          className="btn-glass flex items-center gap-2 text-sm text-content-secondary hover:text-red-500 dark:hover:text-red-400 transition-colors"
        >
          <XCircle className="w-4 h-4" />
          Cancel
        </motion.button>
      )}
    </div>
  )
}
