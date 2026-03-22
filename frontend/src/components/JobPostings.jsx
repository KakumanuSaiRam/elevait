import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Briefcase,
  MapPin,
  DollarSign,
  ExternalLink,
  ChevronDown,
  Building2,
  Globe,
  Zap,
} from 'lucide-react'

function JobCard({ job, index }) {
  const title = job.title || 'Untitled Position'
  const company = job.company || job.company_name || ''
  const location = job.location || ''
  const salaryMin = job.salary_min
  const salaryMax = job.salary_max
  const salary =
    salaryMin && salaryMax
      ? `$${Math.round(salaryMin / 1000)}k-$${Math.round(salaryMax / 1000)}k`
      : salaryMin
        ? `$${Math.round(salaryMin / 1000)}k+`
        : ''
  const url = job.url || job.link || job.apply_url || ''
  const source = job.source || ''
  const posted = job.date_posted || job.posted_date || ''

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        delay: index * 0.06,
        duration: 0.35,
        ease: [0.25, 0.46, 0.45, 0.94],
      }}
      className="glass-subtle rounded-2xl p-4 group transition-all duration-200 hover:shadow-md dark:hover:shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          {/* Title */}
          <h4 className="text-sm font-semibold text-content-primary dark:text-content-inverse group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
            {title}
          </h4>

          {/* Details row */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
            {company && (
              <span className="flex items-center gap-1 text-xs text-content-secondary dark:text-gray-300">
                <Building2 className="w-3 h-3 text-content-tertiary dark:text-gray-500" />
                {company}
              </span>
            )}
            {location && (
              <span className="flex items-center gap-1 text-xs text-content-secondary dark:text-gray-300">
                <MapPin className="w-3 h-3 text-content-tertiary dark:text-gray-500" />
                {location}
              </span>
            )}
            {salary && (
              <span className="flex items-center gap-1 text-xs font-medium text-green-600 dark:text-green-400">
                <DollarSign className="w-3 h-3" />
                {salary}
              </span>
            )}
          </div>

          {/* Source & date row */}
          <div className="flex items-center gap-2 mt-2.5">
            {source && (
              <span className="badge-cyan text-[10px] flex items-center gap-1">
                <Globe className="w-2.5 h-2.5" />
                {source}
              </span>
            )}
            {posted && (
              <span className="text-[10px] text-content-tertiary dark:text-gray-500">
                {posted}
              </span>
            )}
          </div>
        </div>

        {/* External link */}
        {url && (
          <motion.a
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.94 }}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-shrink-0 p-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.06] hover:bg-blue-500/10 dark:hover:bg-blue-400/15 text-content-tertiary hover:text-blue-600 dark:text-gray-500 dark:hover:text-blue-400 transition-all"
            title="View posting"
          >
            <ExternalLink className="w-4 h-4" />
          </motion.a>
        )}
      </div>
    </motion.div>
  )
}

export default function JobPostings({ postings = [] }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [showAll, setShowAll] = useState(false)

  if (!postings.length) return null

  const displayedPostings = showAll ? postings : postings.slice(0, 5)

  return (
    <div className="glass-card rounded-2xl overflow-hidden">
      {/* Collapsible Header */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-5 py-4 flex items-center gap-3.5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
      >
        <div className="w-10 h-10 rounded-full bg-green-500/12 dark:bg-green-400/15 flex items-center justify-center">
          <Briefcase className="w-5 h-5 text-green-600 dark:text-green-400" />
        </div>
        <div className="flex-1 text-left">
          <h3 className="text-sm font-semibold text-content-primary dark:text-content-inverse">
            Real Job Postings Used in Analysis
          </h3>
          <p className="text-xs text-content-tertiary dark:text-gray-500">
            {postings.length} position{postings.length !== 1 ? 's' : ''}{' '}
            analyzed from the job market
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="badge-green text-[10px]">{postings.length}</span>
          <span className="badge-cyan text-[10px] hidden sm:flex items-center gap-1">
            <Zap className="w-2.5 h-2.5" />
            Powered by real market data
          </span>
          <motion.div
            animate={{ rotate: isExpanded ? 180 : 0 }}
            transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
          >
            <ChevronDown className="w-4 h-4 text-content-tertiary dark:text-gray-500" />
          </motion.div>
        </div>
      </button>

      {/* Expandable Body */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 border-t border-black/[0.06] dark:border-white/[0.08] pt-4 space-y-2.5">
              {displayedPostings.map((job, i) => (
                <JobCard key={i} job={job} index={i} />
              ))}

              {postings.length > 5 && (
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setShowAll(!showAll)}
                  className="w-full py-2.5 text-xs font-medium rounded-2xl glass-subtle text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                >
                  {showAll
                    ? 'Show fewer'
                    : `Show all ${postings.length} postings`}
                </motion.button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
