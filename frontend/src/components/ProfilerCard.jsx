import { motion, AnimatePresence } from 'framer-motion'
import { User, Award, Star, Layers, ChevronDown, ChevronUp, Clock, BarChart3, Zap } from 'lucide-react'
import { useState } from 'react'

/* ─── Reduced motion check ─────────────────────────────────────────── */

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* ─── Animation helper ─────────────────────────────────────────────── */

function motionProps(props) {
  if (prefersReducedMotion) return {}
  return props
}

/* ─── Proficiency configuration ─────────────────────────────────── */

const proficiencyConfig = {
  expert: {
    label: 'Expert',
    badge: 'badge-green',
    barColor: 'bg-emerald-500 dark:bg-emerald-400',
    width: 95,
  },
  advanced: {
    label: 'Advanced',
    badge: 'badge-blue',
    barColor: 'bg-primary-500 dark:bg-primary-400',
    width: 78,
  },
  intermediate: {
    label: 'Intermediate',
    badge: 'badge-orange',
    barColor: 'bg-amber-500 dark:bg-amber-400',
    width: 58,
  },
  beginner: {
    label: 'Beginner',
    badge: 'badge-orange',
    barColor: 'bg-orange-500 dark:bg-orange-400',
    width: 35,
  },
  familiar: {
    label: 'Familiar',
    badge: 'badge-neutral',
    barColor: 'bg-content-tertiary dark:bg-gray-500',
    width: 18,
  },
}

function getProficiency(level) {
  return proficiencyConfig[(level || '').toLowerCase()] || proficiencyConfig.intermediate
}

/* ─── Stagger animation variants ────────────────────────────────── */

const containerVariants = prefersReducedMotion
  ? { hidden: { opacity: 1 }, visible: { opacity: 1 } }
  : {
      hidden: { opacity: 0 },
      visible: {
        opacity: 1,
        transition: { staggerChildren: 0.04 },
      },
    }

const itemVariants = prefersReducedMotion
  ? { hidden: { opacity: 1 }, visible: { opacity: 1 } }
  : {
      hidden: { opacity: 0, y: 8 },
      visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
    }

/* ── Group-level animation (animate group as a block, not individual skills) */

const groupContainerVariants = prefersReducedMotion
  ? { hidden: { opacity: 1 }, visible: { opacity: 1 } }
  : {
      hidden: { opacity: 0, y: 6 },
      visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.35, ease: 'easeOut' },
      },
    }

/* ─── Collapsible skill group ───────────────────────────────────── */

function SkillGroup({ category, skills, index }) {
  const [expanded, setExpanded] = useState(true)
  const groupId = `skill-group-${category.replace(/\s+/g, '-').toLowerCase()}`

  return (
    <motion.div
      variants={itemVariants}
      className="mb-5 last:mb-0"
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2.5 w-full text-left mb-2.5 group"
        aria-expanded={expanded}
        aria-controls={groupId}
      >
        <div className="w-6 h-6 rounded-lg glass-subtle flex items-center justify-center flex-shrink-0">
          <Layers className="w-3.5 h-3.5 text-primary-600 dark:text-primary-400" />
        </div>
        <span className="text-xs font-semibold uppercase tracking-wider text-content-secondary dark:text-gray-300 group-hover:text-content-primary dark:group-hover:text-content-inverse transition-colors">
          {category}
        </span>
        <span className="badge-neutral text-[10px] py-0.5 px-1.5">{skills.length}</span>
        <div className="flex-1" />
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-content-tertiary dark:text-gray-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-content-tertiary dark:text-gray-500" />
        )}
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id={groupId}
            {...motionProps({
              initial: { opacity: 0, height: 0 },
              animate: { opacity: 1, height: 'auto' },
              exit: { opacity: 0, height: 0 },
            })}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="overflow-hidden"
            role="group"
            aria-label={`${category} skills`}
          >
            {/* Animate the group as a single block */}
            <motion.div
              variants={groupContainerVariants}
              initial="hidden"
              animate="visible"
              className="space-y-2 pl-1"
            >
              {skills.map((skill, i) => {
                const prof = getProficiency(skill.proficiency)
                return (
                  <div
                    key={skill.name || i}
                    className="group/skill"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-content-primary dark:text-content-inverse flex-1 min-w-0 truncate">
                        {skill.name}
                      </span>

                      {/* Confidence indicator */}
                      <span className={`text-[9px] flex-shrink-0 ${
                        (skill.evidence?.length || 0) >= 3 ? 'text-emerald-500' :
                        (skill.evidence?.length || 0) >= 1 ? 'text-amber-500' : 'text-gray-400'
                      }`} title={`${skill.evidence?.length || 0} evidence spans from resume`}>
                        {(skill.evidence?.length || 0) >= 3 ? '\u25CF High' : (skill.evidence?.length || 0) >= 1 ? '\u25CF Med' : '\u25CF Low'}
                      </span>

                      {/* Progress bar */}
                      <div className="w-20 h-1.5 rounded-full bg-surface-tertiary dark:bg-dark-tertiary overflow-hidden flex-shrink-0">
                        <motion.div
                          {...motionProps({
                            initial: { width: 0 },
                            animate: { width: `${prof.width}%` },
                          })}
                          transition={{ duration: 0.6, ease: 'easeOut' }}
                          className={`h-full rounded-full ${prof.barColor}`}
                          style={prefersReducedMotion ? { width: `${prof.width}%` } : undefined}
                        />
                      </div>

                      <span
                        className={`${prof.badge} text-[10px] flex-shrink-0`}
                        title={`Proficiency: ${prof.label}`}
                      >
                        {prof.label}
                      </span>
                    </div>

                    {/* Evidence spans from resume */}
                    {skill.evidence && skill.evidence.length > 0 && (
                      <div className="mt-1 space-y-0.5">
                        {skill.evidence.slice(0, 2).map((ev, ei) => (
                          <p key={ei} className="text-[10px] text-content-tertiary dark:text-gray-500 pl-2 border-l-2 border-primary-100 dark:border-primary-900 leading-relaxed italic">
                            &ldquo;...{ev}...&rdquo;
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/* ─── Main ProfilerCard component ───────────────────────────────── */

export default function ProfilerCard({ data }) {
  if (!data) return null

  const skills = data.skills || []
  const archetype = data.archetype || ''
  const yearsExperience = data.years_experience
  const currentLevel = data.current_level || ''
  const strengths = data.strengths || []
  const transferableSkills = data.transferable_skills || []

  // Group skills by category
  const grouped = {}
  skills.forEach((skill) => {
    const cat = skill.category || 'Other'
    if (!grouped[cat]) grouped[cat] = []
    grouped[cat].push(skill)
  })

  // Sort each group by proficiency level
  const profOrder = { expert: 0, advanced: 1, intermediate: 2, beginner: 3, familiar: 4 }
  Object.values(grouped).forEach((arr) => {
    arr.sort((a, b) => {
      const aLevel = (a.proficiency || 'intermediate').toLowerCase()
      const bLevel = (b.proficiency || 'intermediate').toLowerCase()
      return (profOrder[aLevel] ?? 3) - (profOrder[bLevel] ?? 3)
    })
  })

  return (
    <motion.div
      {...motionProps({
        initial: { opacity: 0, y: 20 },
        animate: { opacity: 1, y: 0 },
      })}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="h-full"
    >
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-2xl glass-subtle flex items-center justify-center">
          <User className="w-5 h-5 text-primary-600 dark:text-primary-400" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-content-primary dark:text-content-inverse">
            Skill Profile
          </h3>
          <p className="text-xs text-content-tertiary dark:text-gray-500">
            AI-analyzed assessment
          </p>
        </div>
      </div>

      {/* ── Archetype ───────────────────────────────────────────── */}
      {archetype && (
        <motion.div
          {...motionProps({
            initial: { opacity: 0, y: 10 },
            animate: { opacity: 1, y: 0 },
          })}
          transition={{ delay: 0.15 }}
          className="glass-subtle p-4 mb-6"
        >
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="w-7 h-7 rounded-xl glass-subtle flex items-center justify-center">
              <Award className="w-4 h-4 text-primary-600 dark:text-primary-400" />
            </div>
            <span className="text-xs font-medium text-content-secondary dark:text-gray-300">
              Career Archetype
            </span>
          </div>
          <p className="text-base font-bold text-gradient ml-9">{archetype}</p>
        </motion.div>
      )}

      {/* ── Experience & Level badges ───────────────────────────── */}
      {(yearsExperience != null || currentLevel) && (
        <motion.div
          {...motionProps({
            initial: { opacity: 0 },
            animate: { opacity: 1 },
          })}
          transition={{ delay: 0.2 }}
          className="flex flex-wrap gap-2 mb-6"
        >
          {yearsExperience != null && (
            <span className="badge-blue text-xs">
              <Clock className="w-3 h-3" />
              {yearsExperience} {yearsExperience === 1 ? 'year' : 'years'} experience
            </span>
          )}
          {currentLevel && (
            <span className="badge-cyan text-xs">
              <BarChart3 className="w-3 h-3" />
              {currentLevel}
            </span>
          )}
        </motion.div>
      )}

      {/* ── Key Strengths ───────────────────────────────────────── */}
      {strengths.length > 0 && (
        <motion.div
          {...motionProps({
            initial: { opacity: 0 },
            animate: { opacity: 1 },
          })}
          transition={{ delay: 0.25 }}
          className="mb-6"
        >
          <div className="flex items-center gap-2 mb-3">
            <Star className="w-4 h-4 text-primary-600 dark:text-primary-400" />
            <span className="text-sm font-semibold text-content-primary dark:text-content-inverse">
              Key Strengths
            </span>
          </div>
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="flex flex-wrap gap-2"
          >
            {strengths.map((s, i) => (
              <motion.span
                key={i}
                variants={itemVariants}
                className="badge-blue text-xs"
              >
                {s}
              </motion.span>
            ))}
          </motion.div>
        </motion.div>
      )}

      {/* ── Transferable Skills ─────────────────────────────────── */}
      {transferableSkills.length > 0 && (
        <motion.div
          {...motionProps({
            initial: { opacity: 0 },
            animate: { opacity: 1 },
          })}
          transition={{ delay: 0.3 }}
          className="mb-6"
        >
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-accent-500 dark:text-accent-400" />
            <span className="text-sm font-semibold text-content-primary dark:text-content-inverse">
              Transferable Skills
            </span>
          </div>
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="flex flex-wrap gap-2"
          >
            {transferableSkills.map((s, i) => (
              <motion.span
                key={i}
                variants={itemVariants}
                className="badge-cyan text-xs"
              >
                {s}
              </motion.span>
            ))}
          </motion.div>
        </motion.div>
      )}

      {/* ── Skills by Category ──────────────────────────────────── */}
      <div className="border-t border-surface-border dark:border-dark-border pt-5">
        <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse mb-4 flex items-center gap-2">
          Skills Assessment
          <span className="badge-neutral text-[10px] py-0.5">
            {skills.length} skills
          </span>
        </h4>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-h-[420px] overflow-y-auto pr-1 space-y-1"
        >
          {Object.entries(grouped).map(([category, categorySkills], idx) => (
            <SkillGroup
              key={category}
              category={category}
              skills={categorySkills}
              index={idx}
            />
          ))}
        </motion.div>
      </div>
    </motion.div>
  )
}
