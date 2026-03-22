import { useState, useMemo, useEffect } from 'react'
import { motion } from 'framer-motion'
import { ArrowUpDown, Circle, ChevronDown } from 'lucide-react'

/* ── Level helpers ────────────────────────────────────────────── */

const levelRank = { expert: 5, advanced: 4, intermediate: 3, beginner: 2, familiar: 1, none: 0 }

function getLevelNum(level) {
  return levelRank[(level || '').toLowerCase()] || 0
}

const levelBarColors = {
  expert:       'bg-emerald-500 dark:bg-emerald-400',
  advanced:     'bg-primary-500 dark:bg-primary-400',
  intermediate: 'bg-amber-500 dark:bg-amber-400',
  beginner:     'bg-orange-500 dark:bg-orange-400',
  familiar:     'bg-gray-400 dark:bg-gray-500',
  none:         'bg-gray-300 dark:bg-gray-600',
}

/* ── Status from the matched_skills "status" field ────────────── */

function getStatusDisplay(status) {
  switch ((status || '').toLowerCase()) {
    case 'met':
      return {
        label: 'Match',
        dotColor: 'bg-emerald-500',
        textColor: 'text-emerald-600 dark:text-emerald-400',
      }
    case 'partial':
      return {
        label: 'Close',
        dotColor: 'bg-amber-500',
        textColor: 'text-amber-600 dark:text-amber-400',
      }
    case 'missing':
    default:
      return {
        label: 'Gap',
        dotColor: 'bg-red-500',
        textColor: 'text-red-600 dark:text-red-400',
      }
  }
}

/* ── Level bar component ──────────────────────────────────────── */

function LevelBar({ level, delay = 0 }) {
  const num = getLevelNum(level)
  const pct = (num / 5) * 100
  const color = levelBarColors[(level || '').toLowerCase()] || levelBarColors.none

  return (
    <div className="flex items-center gap-2.5">
      <div className="w-20 h-1.5 rounded-full bg-gray-200 dark:bg-gray-700/50 overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, delay, ease: 'easeOut' }}
          className={`h-full rounded-full ${color}`}
        />
      </div>
      <span className="text-[10px] font-medium text-content-tertiary dark:text-gray-500 capitalize w-[4.5rem] truncate">
        {level || 'None'}
      </span>
    </div>
  )
}

/* ── Sortable columns ─────────────────────────────────────────── */

const SORT_KEYS = ['name', 'current', 'required', 'status']

const SORT_LABELS = {
  name: 'Skill',
  current: 'Current Level',
  required: 'Required Level',
  status: 'Status',
}

/* ── Main Component ───────────────────────────────────────────── */

export default function SkillGapMatrix({ gaps = [] }) {
  const [sortKey, setSortKey] = useState('status')
  const [sortAsc, setSortAsc] = useState(true)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  if (!gaps.length) return null

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc)
    } else {
      setSortKey(key)
      setSortAsc(true)
    }
  }

  const getSortDirection = (key) => {
    if (sortKey !== key) return 'none'
    return sortAsc ? 'ascending' : 'descending'
  }

  // Memoised sorted rows
  const sorted = useMemo(() => {
    const statusOrder = { missing: 0, partial: 1, met: 2 }
    const dir = sortAsc ? 1 : -1

    return [...gaps].sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return dir * (a.name || '').localeCompare(b.name || '')
        case 'current':
          return dir * (getLevelNum(a.current) - getLevelNum(b.current))
        case 'required':
          return dir * (getLevelNum(a.required) - getLevelNum(b.required))
        case 'status':
        default: {
          const aOrd = statusOrder[(a.status || '').toLowerCase()] ?? 1
          const bOrd = statusOrder[(b.status || '').toLowerCase()] ?? 1
          return dir * (aOrd - bOrd)
        }
      }
    })
  }, [gaps, sortKey, sortAsc])

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
    >
      {isMobile ? (
        /* ── Mobile Card Layout ────────────────────────────── */
        <div className="space-y-3" role="list" aria-label="Skill gap analysis">
          {sorted.map((gap, i) => {
            const skillName = gap.name || 'Unknown'
            const current = gap.current || 'none'
            const required = gap.required || 'intermediate'
            const statusDisplay = getStatusDisplay(gap.status)
            const shouldAnimate = i < 10

            return (
              <motion.div
                key={skillName}
                className="glass-subtle p-4 rounded-2xl"
                initial={shouldAnimate ? { opacity: 0 } : false}
                animate={shouldAnimate ? { opacity: 1 } : false}
                transition={shouldAnimate ? { delay: i * 0.03 } : undefined}
                role="listitem"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                    {skillName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div
                      className={`w-2.5 h-2.5 rounded-full ${statusDisplay.dotColor}`}
                      aria-hidden="true"
                    />
                    <span className={`text-xs font-semibold ${statusDisplay.textColor}`}>
                      {statusDisplay.label}
                    </span>
                  </div>
                </div>
                <div className="space-y-2">
                  <div>
                    <span className="text-[10px] text-content-tertiary dark:text-gray-500 uppercase tracking-wider">
                      Current
                    </span>
                    <LevelBar level={current} />
                  </div>
                  <div>
                    <span className="text-[10px] text-content-tertiary dark:text-gray-500 uppercase tracking-wider">
                      Required
                    </span>
                    <LevelBar level={required} />
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      ) : (
        /* ── Desktop Table Layout ──────────────────────────── */
        <div role="table" aria-label="Skill gap analysis">
          {/* ── Header Row ─────────────────────────────────── */}
          <div
            className="grid grid-cols-[1.2fr_110px_110px_72px] gap-2 px-3 pb-2.5 border-b border-surface-border dark:border-dark-border"
            role="row"
          >
            {SORT_KEYS.map((key) => (
              <button
                key={key}
                onClick={() => handleSort(key)}
                role="columnheader"
                aria-sort={getSortDirection(key)}
                className={`flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider
                            transition-colors duration-200 group
                            ${key === 'status' ? 'justify-end' : ''}
                            ${sortKey === key
                              ? 'text-primary-600 dark:text-primary-400'
                              : 'text-content-tertiary dark:text-gray-500 hover:text-content-secondary dark:hover:text-gray-300'
                            }`}
              >
                {SORT_LABELS[key]}
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-200
                             ${sortKey === key ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}
                             ${sortKey === key && !sortAsc ? 'rotate-180' : ''}`}
                />
              </button>
            ))}
          </div>

          {/* ── Data Rows ──────────────────────────────────── */}
          <div className="space-y-0.5 mt-1" role="rowgroup">
            {sorted.map((gap, i) => {
              const skillName = gap.name || 'Unknown'
              const current = gap.current || 'none'
              const required = gap.required || 'intermediate'
              const statusDisplay = getStatusDisplay(gap.status)
              const shouldAnimate = i < 10

              return (
                <motion.div
                  key={skillName}
                  initial={shouldAnimate ? { opacity: 0, x: -10 } : false}
                  animate={shouldAnimate ? { opacity: 1, x: 0 } : false}
                  transition={shouldAnimate ? { delay: i * 0.035, duration: 0.35 } : undefined}
                  role="row"
                  className={`grid grid-cols-[1.2fr_110px_110px_72px] gap-2 items-center px-3 py-2.5 rounded-2xl
                              transition-colors duration-200
                              ${i % 2 === 0
                                ? 'glass-subtle'
                                : 'bg-transparent hover:bg-surface-tertiary/40 dark:hover:bg-white/[0.02]'
                              }`}
                >
                  {/* Skill name */}
                  <span className="text-xs font-medium text-content-primary dark:text-content-inverse truncate" role="cell">
                    {skillName}
                  </span>

                  {/* Current level bar */}
                  <div role="cell">
                    <LevelBar level={current} delay={shouldAnimate ? i * 0.035 + 0.1 : 0} />
                  </div>

                  {/* Required level bar */}
                  <div role="cell">
                    <LevelBar level={required} delay={shouldAnimate ? i * 0.035 + 0.15 : 0} />
                  </div>

                  {/* Status indicator */}
                  <div className="flex items-center justify-end gap-1.5" role="cell">
                    <div className={`w-2 h-2 rounded-full ${statusDisplay.dotColor}`} aria-hidden="true" />
                    <span className={`text-[10px] font-semibold ${statusDisplay.textColor}`}>
                      {statusDisplay.label}
                    </span>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Legend ──────────────────────────────────────────── */}
      <div className="flex items-center gap-5 mt-4 pt-3.5 border-t border-surface-border dark:border-dark-border" role="note" aria-label="Legend">
        {[
          { color: 'bg-emerald-500', label: 'Match' },
          { color: 'bg-amber-500', label: 'Close' },
          { color: 'bg-red-500', label: 'Gap' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full ${color}`} aria-hidden="true" />
            <span className="text-[10px] font-medium text-content-tertiary dark:text-gray-500">
              {label}
            </span>
          </div>
        ))}
      </div>
    </motion.div>
  )
}
