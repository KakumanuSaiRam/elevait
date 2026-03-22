import { motion } from 'framer-motion'
import {
  Target,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  TrendingUp,
  ExternalLink,
  Clock,
  Briefcase,
  FileText,
  Check,
  X,
  Info,
} from 'lucide-react'
import ReadinessScore from './ReadinessScore'
import SkillGapMatrix from './SkillGapMatrix'

/* ─── Importance badge mapping ──────────────────────────────────── */

const importanceBadge = {
  critical: 'badge-red',
  high: 'badge-orange',
  medium: 'badge-blue',
  low: 'badge-green',
}

/* ─── Stagger animation variants ────────────────────────────────── */

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
}

/* ─── EffortBasisLink — maps known resources to real URLs ────────── */

function EffortBasisLink({ basis }) {
  const resourceLinks = {
    'Coursera': 'https://www.coursera.org',
    'fast.ai': 'https://www.fast.ai',
    'HuggingFace': 'https://huggingface.co/learn',
    'Andrew Ng': 'https://www.coursera.org/instructor/andrewng',
    'Alex Xu': 'https://www.amazon.com/System-Design-Interview-insiders-Second/dp/B08CMF2CQF',
    'LangChain': 'https://python.langchain.com/docs/tutorials',
    'HashiCorp': 'https://developer.hashicorp.com/terraform/tutorials',
    'Docker': 'https://docs.docker.com/get-started/',
    'AWS': 'https://aws.amazon.com/training/',
    'MongoDB': 'https://learn.mongodb.com/',
    'Redis': 'https://university.redis.io/',
    'Elastic': 'https://www.elastic.co/training/',
    'DSPy': 'https://dspy.ai/',
    'MLflow': 'https://mlflow.org/docs/latest/tutorials-and-examples/index.html',
    'SQLZoo': 'https://sqlzoo.net/',
    'Made With ML': 'https://madewithml.com/',
    'Confluent': 'https://developer.confluent.io/',
    'Sam Newman': 'https://samnewman.io/books/building_microservices_2nd_edition/',
    'Scrum Guide': 'https://scrumguides.org/',
  }

  for (const [name, url] of Object.entries(resourceLinks)) {
    if (basis.includes(name)) {
      return (
        <span>
          {basis.split(name)[0]}
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
            {name}
          </a>
          {basis.split(name).slice(1).join(name)}
        </span>
      )
    }
  }
  return <span>{basis}</span>
}

/* ─── Main GapAnalystCard component ─────────────────────────────── */

export default function GapAnalystCard({ data, realJds, onMarkGap }) {
  if (!data) return null

  const readinessScore = data.readiness_score ?? 0
  const targetRole = data.target_role || ''
  const matchedSkills = data.matched_skills || []
  const gaps = data.gaps || []
  const marketInsights = data.market_insights || ''
  const summary = data.summary || ''
  const jobCount = realJds?.length || 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl glass-subtle flex items-center justify-center">
            <Target className="w-5 h-5 text-accent-500 dark:text-accent-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-content-primary dark:text-content-inverse">
              Gap Analysis
            </h3>
            <p className="text-xs text-content-secondary dark:text-gray-400">
              Real market comparison
            </p>
          </div>
        </div>

        {jobCount > 0 && (
          <span className="badge-cyan text-[10px]">
            <Briefcase className="w-3 h-3" />
            {jobCount} job {jobCount === 1 ? 'posting' : 'postings'}
          </span>
        )}
      </div>

      {/* ── Target Role ─────────────────────────────────────────── */}
      {targetRole && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-subtle p-3 mb-6 flex items-center gap-2.5"
        >
          <Briefcase className="w-4 h-4 text-primary-600 dark:text-primary-400 flex-shrink-0" />
          <span className="text-xs font-medium text-content-secondary dark:text-gray-300">
            Target:
          </span>
          <span className="text-sm font-semibold text-gradient">{targetRole}</span>
        </motion.div>
      )}

      {/* ── Readiness Score + Matched Skills Summary ────────────── */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="glass-subtle p-5 mb-6"
      >
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <ReadinessScore score={readinessScore} />

          <div className="flex-1 space-y-4 w-full">
            {/* Matched Skills */}
            {matchedSkills.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                    Matched Skills
                  </span>
                  <span className="badge-green text-[10px] py-0.5 px-1.5">
                    {matchedSkills.length}
                  </span>
                </div>
                <motion.div
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                  className="flex flex-wrap gap-1.5"
                >
                  {matchedSkills.slice(0, 12).map((skill, i) => (
                    <motion.span
                      key={typeof skill === 'string' ? skill : skill.name || i}
                      variants={itemVariants}
                      className="badge-green text-[10px]"
                    >
                      {typeof skill === 'string' ? skill : skill.name}
                    </motion.span>
                  ))}
                  {matchedSkills.length > 12 && (
                    <span className="badge-neutral text-[10px]">
                      +{matchedSkills.length - 12} more
                    </span>
                  )}
                </motion.div>
              </div>
            )}

            {/* Gap count summary */}
            {gaps.length > 0 && (
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-sm font-medium text-content-primary dark:text-content-inverse">
                  {gaps.length} skill {gaps.length === 1 ? 'gap' : 'gaps'} identified
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Score Breakdown — shows HOW the score was calculated */}
        {data.score_breakdown && (
          <div className="glass-subtle rounded-2xl p-4 mt-4">
            <h4 className="text-xs font-semibold text-content-secondary dark:text-gray-400 uppercase tracking-wider mb-3">
              How this score was calculated
            </h4>
            <div className="space-y-2">
              {Object.entries(data.score_breakdown).map(([key, item]) => (
                <div key={key} className="flex items-center justify-between text-sm">
                  <span className="text-content-secondary dark:text-gray-300">{item.detail}</span>
                  <span className={`font-semibold tabular-nums ${
                    item.value >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}>
                    {item.value >= 0 ? '+' : ''}{item.value}
                  </span>
                </div>
              ))}
            </div>
            {data.score_formula && (
              <p className="text-[10px] text-content-tertiary mt-3 font-mono bg-black/[0.03] dark:bg-white/[0.03] rounded-lg px-3 py-1.5">
                {data.score_formula}
              </p>
            )}
            {data.confidence_band > 0 && (
              <p className="text-xs text-content-tertiary mt-2">
                Confidence: &plusmn;{data.confidence_band} points
                {data.score_explanation?.includes('job postings') && ' \u2022 Based on real job postings'}
              </p>
            )}
          </div>
        )}

        {/* Methodology — credible sourcing */}
        <details className="mt-3 group/method">
          <summary className="text-[11px] font-medium text-primary-600 dark:text-primary-400 cursor-pointer hover:underline flex items-center gap-1">
            <Info className="w-3 h-3" />
            How we calculate this score — methodology & sources
          </summary>
          <div className="mt-2 glass-subtle rounded-xl p-3 space-y-2 text-[11px] text-content-secondary dark:text-gray-300">
            <p>
              <strong>Skills matching</strong> is determined by comparing your resume-extracted skills against requirements found in real job postings scraped from Indeed and Google Jobs.
            </p>
            <p>
              <strong>Experience bonus</strong> follows industry-standard leveling (
              <a href="https://www.levels.fyi/blog/seniority-levels-explained" target="_blank" rel="noopener noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">levels.fyi</a>
              ).
            </p>
            <p>
              <strong>Effort estimates</strong> are sourced from real course durations:
              Coursera, fast.ai, HuggingFace Learn, official documentation, and
              <a href="https://www.coursera.org/professional-certificates" target="_blank" rel="noopener noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline ml-1">professional certificate programs</a>.
            </p>
            <p>
              <strong>Confidence band</strong> narrows as more job postings are analyzed. With 8+ postings, the band is typically &plusmn;5 points.
            </p>
            <p className="text-content-tertiary italic">
              This score is computed deterministically — the same inputs always produce the same score.
              <a href="https://en.wikipedia.org/wiki/Reproducibility" target="_blank" rel="noopener noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline ml-1">Reproducibility</a> is a core design principle.
            </p>
          </div>
        </details>
      </motion.div>

      {/* ── Skill Gap Matrix ────────────────────────────────────── */}
      {matchedSkills.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
          className="mb-6"
        >
          <SkillGapMatrix gaps={matchedSkills} />
        </motion.div>
      )}

      {/* ── Gap Details & Resources ─────────────────────────────── */}
      {gaps.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mb-6"
        >
          <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse mb-3 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary-600 dark:text-primary-400" />
            Gap Details & Resources
          </h4>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-3 max-h-[380px] overflow-y-auto pr-1"
          >
            {gaps.map((gap, i) => {
              const name = gap.skill || 'Unknown'
              const importance = (gap.importance || 'medium').toLowerCase()
              const hours = gap.estimated_hours
              const resource = gap.resource || {}
              const foundInJds = gap.found_in_jds || 0

              return (
                <motion.div
                  key={name + i}
                  variants={itemVariants}
                  className="glass-subtle p-4"
                >
                  {/* Gap header row */}
                  <div className="flex items-start justify-between mb-2.5">
                    <span className="text-base font-semibold text-content-primary dark:text-content-inverse">
                      {name}
                    </span>
                    <span className={`${importanceBadge[importance] || 'badge-blue'} text-[10px] flex-shrink-0 ml-2`}>
                      {importance}
                    </span>
                  </div>

                  {/* Metadata row */}
                  <div className="flex flex-wrap items-center gap-3 mb-2">
                    {foundInJds > 0 && (
                      <span className="flex items-center gap-1 text-sm text-content-secondary dark:text-gray-300">
                        <FileText className="w-3.5 h-3.5" />
                        Found in {foundInJds} JD{foundInJds !== 1 ? 's' : ''}
                      </span>
                    )}
                  </div>

                  {/* Effort estimate — honest range, not point estimate */}
                  <div className="flex flex-wrap items-center gap-3 mb-2">
                    {gap.estimated_hours_min != null && gap.estimated_hours_max != null ? (
                      <span className="flex items-center gap-1 text-sm text-content-secondary dark:text-gray-300">
                        <Clock className="w-3.5 h-3.5" />
                        {gap.estimated_hours_min}-{gap.estimated_hours_max}h to learn
                      </span>
                    ) : gap.estimated_hours ? (
                      <span className="flex items-center gap-1 text-sm text-content-secondary dark:text-gray-300">
                        <Clock className="w-3.5 h-3.5" />
                        ~{gap.estimated_hours}h (AI estimate)
                      </span>
                    ) : null}
                    {gap.effort_basis && (
                      <span className="text-xs text-content-tertiary">
                        <span className="font-medium">Source: </span>
                        <EffortBasisLink basis={gap.effort_basis} />
                      </span>
                    )}
                  </div>

                  {/* Effort disclaimer */}
                  {gap.effort_disclaimer && (
                    <p className="text-[10px] text-content-tertiary italic mb-2">{gap.effort_disclaimer}</p>
                  )}

                  {/* Evidence Quotes */}
                  {gap.evidence_quotes && gap.evidence_quotes.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <span className="text-[10px] font-semibold text-content-tertiary uppercase tracking-wider">Found in job postings:</span>
                      {gap.evidence_quotes.slice(0, 3).map((quote, qi) => (
                        <p key={qi} className="text-xs text-content-secondary dark:text-gray-300 pl-3 border-l-2 border-primary-200 dark:border-primary-800 italic">
                          &ldquo;{quote}&rdquo;
                        </p>
                      ))}
                    </div>
                  )}

                  {/* User control buttons */}
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      onClick={() => onMarkGap && onMarkGap(gap.skill, 'mark_known')}
                      className="text-xs px-3 py-1.5 rounded-xl glass-subtle hover:bg-emerald-50 dark:hover:bg-emerald-500/10 text-content-secondary hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors flex items-center gap-1.5"
                    >
                      <Check className="w-3 h-3" />
                      I already know this
                    </button>
                    <button
                      onClick={() => onMarkGap && onMarkGap(gap.skill, 'mark_irrelevant')}
                      className="text-xs px-3 py-1.5 rounded-xl glass-subtle hover:bg-red-50 dark:hover:bg-red-500/10 text-content-secondary hover:text-red-600 dark:hover:text-red-400 transition-colors flex items-center gap-1.5"
                    >
                      <X className="w-3 h-3" />
                      Not relevant
                    </button>
                  </div>

                  {/* Resource link */}
                  {resource && resource.name && (
                    <a
                      href={resource.url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-primary-600 dark:text-primary-400 hover:underline transition-colors mt-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      {resource.name}
                      {resource.type ? (
                        <span className="badge-neutral text-[9px] py-0 px-1.5">{resource.type}</span>
                      ) : null}
                    </a>
                  )}
                </motion.div>
              )
            })}
          </motion.div>
        </motion.div>
      )}

      {/* ── Market Insights ─────────────────────────────────────── */}
      {marketInsights && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.35 }}
          className="border-t border-surface-border dark:border-dark-border pt-5 mb-5"
        >
          <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse mb-3 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-accent-500 dark:text-accent-400" />
            Market Insights
          </h4>
          <p className="text-sm text-content-primary dark:text-gray-200 leading-relaxed">
            {marketInsights}
          </p>
        </motion.div>
      )}

      {/* ── Summary ─────────────────────────────────────────────── */}
      {summary && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className={`glass-subtle p-4 ${marketInsights ? '' : 'border-t border-surface-border dark:border-dark-border mt-5 pt-5'}`}
        >
          <p className="text-sm text-content-primary dark:text-gray-200 leading-relaxed italic">
            {summary}
          </p>
        </motion.div>
      )}
    </motion.div>
  )
}
