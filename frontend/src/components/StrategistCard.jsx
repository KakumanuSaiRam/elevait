import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Map, Calendar, ChevronDown, ChevronRight, CheckCircle2, Clock,
  Layers, X, Lightbulb, FolderGit2, ArrowRight, Flame, Target
} from 'lucide-react'

/* ─── Reduced motion check ─────────────────────────────────────────── */

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* ─── Animation helper ─────────────────────────────────────────────── */

function motionProps(props) {
  if (prefersReducedMotion) return {}
  return props
}

const priorityBadge = {
  critical: 'badge-red',
  high: 'badge-orange',
  medium: 'badge-blue',
}

function PhaseCard({ phase, index, isExpanded, onToggle }) {
  const phaseName = phase.name || `Phase ${index + 1}`
  const duration = phase.days || ''
  const tasks = phase.tasks || []
  const focus = phase.focus || ''
  const phaseId = `phase-content-${index}`

  return (
    <motion.div
      {...motionProps({
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
      })}
      transition={{ delay: index * 0.08, duration: 0.4, ease: 'easeOut' }}
      className="glass-subtle overflow-hidden"
    >
      {/* Phase header button */}
      <button
        onClick={onToggle}
        aria-expanded={isExpanded}
        aria-controls={phaseId}
        className="w-full px-4 py-3.5 flex items-center gap-3.5 text-left
                   hover:bg-primary-50/40 dark:hover:bg-white/[0.03] transition-colors duration-200"
      >
        {/* Phase number circle */}
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-500 to-primary-700
                        dark:from-primary-400 dark:to-primary-600
                        flex items-center justify-center flex-shrink-0
                        text-xs font-bold text-white shadow-glow-blue">
          {index + 1}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-content-primary dark:text-content-inverse">
              {phaseName}
            </span>
            {duration && (
              <span className="badge-cyan text-[10px]">
                <Clock className="w-3 h-3" />
                {duration} days
              </span>
            )}
          </div>
          {focus && (
            <p className="text-xs text-content-secondary dark:text-gray-400 mt-0.5 truncate">
              {focus}
            </p>
          )}
        </div>

        <motion.div
          animate={{ rotate: isExpanded ? 180 : 0 }}
          transition={{ duration: 0.25 }}
          className="flex-shrink-0"
        >
          <ChevronDown className="w-4 h-4 text-content-tertiary dark:text-gray-500" />
        </motion.div>
      </button>

      {/* Expandable tasks */}
      <AnimatePresence>
        {isExpanded && tasks.length > 0 && (
          <motion.div
            id={phaseId}
            {...motionProps({
              initial: { height: 0, opacity: 0 },
              animate: { height: 'auto', opacity: 1 },
              exit: { height: 0, opacity: 0 },
            })}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-2 space-y-2.5 border-t border-surface-border dark:border-dark-border">
              {tasks.map((task, ti) => {
                const taskText = typeof task === 'string' ? task : task.task || ''
                const taskHours = typeof task === 'object' ? (task.hours || 0) : 0
                const taskPriority = typeof task === 'object' ? (task.priority || '') : ''
                const taskWhy = typeof task === 'object' ? (task.why || '') : ''

                return (
                  <div
                    key={ti}
                    className="flex items-start gap-2.5 py-1"
                  >
                    <CheckCircle2 className="w-4 h-4 text-primary-500 dark:text-primary-400 mt-0.5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-content-primary dark:text-content-inverse leading-relaxed">
                          {taskText}
                        </span>
                        {taskHours > 0 && (
                          <span className="text-[10px] text-content-tertiary dark:text-gray-500 font-medium">
                            ~{taskHours}h
                          </span>
                        )}
                        {taskPriority && (
                          <span className={`text-[10px] ${priorityBadge[taskPriority] || 'badge-blue'}`}>
                            {taskPriority}
                          </span>
                        )}
                      </div>
                      {taskWhy && (
                        <p className="text-[10px] text-content-tertiary dark:text-gray-500 mt-1 leading-relaxed">
                          {taskWhy}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default function StrategistCard({ data }) {
  const [expandedPhase, setExpandedPhase] = useState(0)

  if (!data) return null

  const phases = data.phases || []
  const priorityStack = data.priority_stack || []
  const skipList = data.skip_list || []
  const portfolioProjects = data.portfolio_projects || []
  const readyBy = data.ready_by_date || ''
  const weeklyHours = data.weekly_hours_needed || 0
  const totalHours = phases.reduce(
    (sum, p) => sum + (p.tasks || []).reduce((s, t) => s + (typeof t === 'object' ? (t.hours || 0) : 0), 0),
    0
  )

  const togglePhase = (index) => {
    setExpandedPhase(expandedPhase === index ? -1 : index)
  }

  return (
    <motion.div
      {...motionProps({
        initial: { opacity: 0, y: 20 },
        animate: { opacity: 1, y: 0 },
      })}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-purple-100 dark:bg-purple-500/15
                          flex items-center justify-center">
            <Map className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-content-primary dark:text-content-inverse">
              Career Strategy
            </h3>
            <p className="text-xs text-content-tertiary dark:text-gray-500">
              Personalized roadmap
            </p>
          </div>
        </div>
      </div>

      {/* ── Stats Row ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {phases.length > 0 && (
          <div className="glass-subtle p-3.5 text-center">
            <p className="text-xl font-bold text-primary-600 dark:text-primary-400">{phases.length}</p>
            <p className="text-[10px] font-medium text-content-tertiary dark:text-gray-500 mt-0.5">
              Phases
            </p>
          </div>
        )}
        {totalHours > 0 && (
          <div className="glass-subtle p-3.5 text-center">
            <p className="text-xl font-bold text-accent-500 dark:text-accent-400">{totalHours}</p>
            <p className="text-[10px] font-medium text-content-tertiary dark:text-gray-500 mt-0.5">
              Total Hours
            </p>
          </div>
        )}
        {weeklyHours > 0 && (
          <div className="glass-subtle p-3.5 text-center">
            <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{weeklyHours}</p>
            <p className="text-[10px] font-medium text-content-tertiary dark:text-gray-500 mt-0.5">
              Hours / Week
            </p>
          </div>
        )}
        {readyBy && (
          <div className="glass-subtle p-3.5 text-center">
            <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 leading-tight">
              {readyBy}
            </p>
            <p className="text-[10px] font-medium text-content-tertiary dark:text-gray-500 mt-0.5">
              Ready By
            </p>
          </div>
        )}
      </div>

      {/* ── Phased Learning Plan ──────────────────────────────── */}
      {phases.length > 0 && (
        <div className="mb-6">
          <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse mb-3 flex items-center gap-2">
            <Layers className="w-4 h-4 text-primary-600 dark:text-primary-400" />
            Phased Learning Plan
          </h4>
          <div className="space-y-2.5">
            {phases.map((phase, i) => (
              <PhaseCard
                key={i}
                phase={phase}
                index={i}
                isExpanded={expandedPhase === i}
                onToggle={() => togglePhase(i)}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Priority Stack & Skip List ────────────────────────── */}
      {(priorityStack.length > 0 || skipList.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          {/* Priority Stack */}
          {priorityStack.length > 0 && (
            <motion.div
              {...motionProps({
                initial: { opacity: 0, y: 10 },
                animate: { opacity: 1, y: 0 },
              })}
              transition={{ delay: 0.15 }}
              className="glass-subtle p-4"
            >
              <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse mb-3 flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-500 dark:text-orange-400" />
                Priority Stack
              </h4>
              <div className="space-y-2.5" role="list" aria-label="Priority stack">
                {priorityStack.map((item, i) => {
                  const text = typeof item === 'string' ? item : item.name || item.skill || ''
                  return (
                    <div
                      key={i}
                      className="flex items-center gap-2.5"
                      role="listitem"
                    >
                      <span className="text-[10px] font-mono font-semibold text-primary-600 dark:text-primary-400 w-5 text-right">
                        {i + 1}.
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-primary-500 dark:text-primary-400" />
                      <span className="text-xs text-content-primary dark:text-content-inverse">
                        {text}
                      </span>
                    </div>
                  )
                })}
              </div>
            </motion.div>
          )}

          {/* Skip List */}
          {skipList.length > 0 && (
            <motion.div
              {...motionProps({
                initial: { opacity: 0, y: 10 },
                animate: { opacity: 1, y: 0 },
              })}
              transition={{ delay: 0.2 }}
              className="glass-subtle p-4"
            >
              <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse mb-3 flex items-center gap-2">
                <X className="w-4 h-4 text-red-500 dark:text-red-400" />
                Skip for Now
              </h4>
              <div className="space-y-2.5" role="list" aria-label="Skills to skip">
                {skipList.map((item, i) => {
                  const text = typeof item === 'string' ? item : item.name || item.skill || ''
                  return (
                    <div
                      key={i}
                      className="flex items-center gap-2.5"
                      role="listitem"
                    >
                      <X className="w-3.5 h-3.5 text-content-tertiary dark:text-gray-500 flex-shrink-0" />
                      <span className="text-xs text-content-secondary dark:text-gray-300 line-through">
                        {text}
                      </span>
                    </div>
                  )
                })}
              </div>
            </motion.div>
          )}
        </div>
      )}

      {/* ── Portfolio Projects ────────────────────────────────── */}
      {portfolioProjects.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse mb-3 flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-accent-500 dark:text-accent-400" />
            Portfolio Project Ideas
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {portfolioProjects.map((project, i) => {
              const name = typeof project === 'string'
                ? project
                : project.project || project.name || ''
              const addressesGap = typeof project === 'object'
                ? (project.addresses_gap || '') : ''
              const hours = typeof project === 'object'
                ? (project.estimated_hours || 0) : 0

              return (
                <motion.div
                  key={i}
                  {...motionProps({
                    initial: { opacity: 0, y: 10 },
                    animate: { opacity: 1, y: 0 },
                  })}
                  transition={{ delay: i * 0.08, duration: 0.35 }}
                  className="glass-subtle p-4 hover:shadow-glass transition-shadow duration-200"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <Lightbulb className="w-4 h-4 text-amber-500 dark:text-amber-400 flex-shrink-0" />
                    <span className="text-xs font-semibold text-content-primary dark:text-content-inverse">
                      {name}
                    </span>
                  </div>
                  {addressesGap && (
                    <p className="text-[11px] text-content-secondary dark:text-gray-300 mb-2 leading-relaxed pl-6">
                      Addresses: {addressesGap}
                    </p>
                  )}
                  {hours > 0 && (
                    <div className="pl-6">
                      <span className="badge-cyan text-[10px]">
                        <Clock className="w-3 h-3" />
                        ~{hours}h estimated
                      </span>
                    </div>
                  )}
                </motion.div>
              )
            })}
          </div>
        </div>
      )}
    </motion.div>
  )
}
