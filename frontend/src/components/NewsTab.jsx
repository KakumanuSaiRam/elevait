import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bookmark,
  BookmarkCheck,
  Share2,
  ExternalLink,
  Newspaper,
  RefreshCw,
  Loader2,
  TrendingUp,
  Target,
  Briefcase,
  BookOpen,
} from 'lucide-react'

/* -- Animation variants --------------------------------------------------- */

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: i * 0.06,
      duration: 0.4,
      ease: [0.25, 0.46, 0.45, 0.94],
    },
  }),
}

const toastVariants = {
  hidden: { opacity: 0, y: 20, scale: 0.95 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, y: 10, scale: 0.95, transition: { duration: 0.15 } },
}

/* -- Category definitions ------------------------------------------------- */

const CATEGORIES = [
  { id: 'all', label: 'All', Icon: Newspaper },
  { id: 'trending', label: 'Trending', Icon: TrendingUp },
  { id: 'target_role', label: 'For Your Target Role', Icon: Target },
  { id: 'current_role', label: 'Career Growth', Icon: Briefcase },
  { id: 'skills', label: 'Skills & Learning', Icon: BookOpen },
]

/* -- Category styling maps ------------------------------------------------ */

const CATEGORY_COLORS = {
  general: 'bg-primary-500',
  trending: 'bg-red-500',
  target_role: 'bg-emerald-500',
  current_role: 'bg-amber-500',
  skills: 'bg-violet-500',
}

const CATEGORY_LABELS = {
  general: 'NEWS',
  trending: 'TRENDING',
  target_role: 'YOUR ROLE',
  current_role: 'CAREER',
  skills: 'SKILLS',
}

/* -- Helpers -------------------------------------------------------------- */

function timeAgo(dateString) {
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

function deduplicateArticles(articles) {
  const seen = new Set()
  return articles.filter((a) => {
    if (!a || !a.id) return false
    if (seen.has(a.id)) return false
    seen.add(a.id)
    return true
  })
}

function stripTitleSuffix(title) {
  return title.replace(/ - [^-]*$/, '')
}

function getHostname(url) {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

/* -- Skeleton Card (Magazine Style) --------------------------------------- */

function SkeletonCard() {
  return (
    <div className="glass-card rounded-2xl overflow-hidden animate-pulse">
      {/* Image placeholder */}
      <div className="aspect-[2/1] bg-gray-300/40 dark:bg-white/10" />
      {/* Content */}
      <div className="p-5">
        {/* Title lines */}
        <div className="space-y-2 mb-3">
          <div className="h-5 w-full rounded bg-gray-300/40 dark:bg-white/10" />
          <div className="h-5 w-3/4 rounded bg-gray-300/30 dark:bg-white/[0.06]" />
        </div>
        {/* Summary lines */}
        <div className="space-y-1.5 mb-4">
          <div className="h-3.5 w-full rounded bg-gray-300/25 dark:bg-white/[0.05]" />
          <div className="h-3.5 w-5/6 rounded bg-gray-300/20 dark:bg-white/[0.04]" />
        </div>
        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t border-black/[0.04] dark:border-white/[0.06]">
          <div className="flex items-center gap-2">
            <div className="h-4 w-4 rounded-sm bg-gray-300/30 dark:bg-white/[0.06]" />
            <div className="h-3 w-20 rounded bg-gray-300/30 dark:bg-white/[0.06]" />
            <div className="h-3 w-12 rounded bg-gray-300/25 dark:bg-white/[0.05]" />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-8 w-16 rounded-xl bg-gray-300/30 dark:bg-white/[0.06]" />
            <div className="h-8 w-8 rounded-xl bg-gray-300/30 dark:bg-white/[0.06]" />
            <div className="h-8 w-8 rounded-xl bg-gray-300/30 dark:bg-white/[0.06]" />
          </div>
        </div>
      </div>
    </div>
  )
}

/* -- News Card (Premium Magazine Style) ----------------------------------- */

function NewsCard({ article, index, isSaved, onToggleSave, onShare }) {
  const title = article.title || 'Untitled'
  const summary = article.summary || article.description || ''
  const source = article.source || ''
  const url = article.url || article.link || '#'
  const published = article.published_at || article.date || ''
  const category = article.category || 'general'
  const image = article.image || ''

  const computedTimeAgo = useMemo(() => timeAgo(published), [published])

  const hostname = useMemo(() => getHostname(url), [url])

  const cleanTitle = useMemo(() => stripTitleSuffix(title), [title])

  const badgeColor = CATEGORY_COLORS[category] || CATEGORY_COLORS.general
  const badgeLabel = CATEGORY_LABELS[category] || 'NEWS'

  return (
    <motion.article
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      className="glass-card rounded-2xl overflow-hidden group hover:shadow-lg
                 dark:hover:shadow-xl transition-shadow duration-300"
    >
      {/* Image section */}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="block relative"
      >
        {image ? (
          <div className="relative aspect-[2/1] sm:aspect-[2.5/1] overflow-hidden bg-gray-100 dark:bg-dark-tertiary">
            <img
              src={image}
              alt=""
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              onError={(e) => {
                e.target.style.display = 'none'
                if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex'
              }}
              loading="lazy"
            />
            {/* Fallback gradient if image fails to load */}
            <div
              className="absolute inset-0 bg-gradient-to-br from-primary-500/80 to-violet-600/80 items-center justify-center hidden"
            >
              <span className="text-white/80 text-lg font-bold">
                {source || 'News'}
              </span>
            </div>
            {/* Gradient overlay for badge readability */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
          </div>
        ) : (
          /* No image -- gradient placeholder */
          <div className="relative aspect-[3/1] bg-gradient-to-br from-primary-500 to-violet-600 flex items-center justify-center">
            <span className="text-white/60 text-2xl font-bold tracking-wider">
              {source || 'NEWS'}
            </span>
          </div>
        )}

        {/* Overlay badges */}
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider text-white shadow-sm ${badgeColor}`}
          >
            {badgeLabel}
          </span>
        </div>

        {/* Source badge on image */}
        {source && (
          <div className="absolute bottom-3 right-3">
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-black/50 text-white/90 backdrop-blur-sm">
              {source}
            </span>
          </div>
        )}
      </a>

      {/* Content section */}
      <div className="p-5">
        {/* Title */}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block group/title"
        >
          <h3
            className="text-lg sm:text-xl font-bold text-content-primary dark:text-content-inverse
                        leading-snug mb-2 group-hover/title:text-primary-600
                        dark:group-hover/title:text-primary-400 transition-colors line-clamp-2"
          >
            {cleanTitle}
          </h3>
        </a>

        {/* Summary */}
        {summary && (
          <p className="text-sm text-content-secondary dark:text-gray-300 leading-relaxed line-clamp-2 mb-4">
            {summary}
          </p>
        )}

        {/* Footer: source + time | actions */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Source favicon + name */}
            {source && (
              <div className="flex items-center gap-1.5">
                {hostname && (
                  <img
                    src={`https://www.google.com/s2/favicons?domain=${hostname}&sz=16`}
                    alt=""
                    className="w-4 h-4 rounded-sm"
                    onError={(e) => {
                      e.target.style.display = 'none'
                    }}
                  />
                )}
                <span className="text-xs font-medium text-content-secondary dark:text-gray-400">
                  {source}
                </span>
              </div>
            )}
            {computedTimeAgo && (
              <span className="text-xs text-content-tertiary dark:text-gray-500">
                {computedTimeAgo}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {/* Read button */}
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium
                         text-primary-600 dark:text-primary-400
                         hover:bg-primary-50 dark:hover:bg-primary-500/10
                         transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Read
            </a>

            {/* Share button */}
            <button
              onClick={() => onShare(article)}
              className="p-2 rounded-xl text-content-tertiary hover:text-primary-500
                         hover:bg-primary-50 dark:hover:bg-primary-500/10
                         transition-colors"
              title="Share"
              aria-label="Share article"
            >
              <Share2 className="w-4 h-4" />
            </button>

            {/* Bookmark button */}
            <button
              onClick={() => onToggleSave(article)}
              className={`p-2 rounded-xl transition-colors ${
                isSaved
                  ? 'text-primary-500 bg-primary-50 dark:bg-primary-500/10'
                  : 'text-content-tertiary hover:text-primary-500 hover:bg-primary-50 dark:hover:bg-primary-500/10'
              }`}
              title={isSaved ? 'Saved' : 'Save'}
              aria-label={isSaved ? 'Unsave article' : 'Save article'}
            >
              {isSaved ? (
                <BookmarkCheck className="w-4 h-4" />
              ) : (
                <Bookmark className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  )
}

/* -- Empty State ---------------------------------------------------------- */

function EmptyState({ category }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col items-center justify-center py-20 text-center"
    >
      <div className="w-16 h-16 rounded-full bg-gray-200/50 dark:bg-white/[0.06] flex items-center justify-center mb-4">
        <Newspaper className="w-8 h-8 text-content-tertiary dark:text-gray-500 opacity-60" />
      </div>
      <p className="text-sm text-content-secondary dark:text-gray-300 mb-1">
        No news found for this category
      </p>
      <p className="text-xs text-content-tertiary dark:text-gray-500">
        {category === 'all'
          ? 'Try refreshing or check back later'
          : 'Try selecting a different category or refreshing'}
      </p>
    </motion.div>
  )
}

/* -- Target Role Placeholder ---------------------------------------------- */

function TargetRolePlaceholder() {
  return (
    <div className="glass-card rounded-2xl p-8 text-center max-w-md mx-auto">
      <Target className="w-12 h-12 text-content-tertiary mx-auto mb-4" />
      <h3 className="text-lg font-semibold text-content-primary dark:text-content-inverse mb-2">
        Personalized News Coming Soon
      </h3>
      <p className="text-sm text-content-secondary dark:text-gray-300 mb-4">
        Complete your career gap analysis first, and we'll curate news articles
        specifically relevant to your skill gaps and target role.
      </p>
      <p className="text-xs text-content-tertiary">
        Head to the{' '}
        <span className="text-primary-600 font-semibold">Analyze</span> tab to
        get started.
      </p>
    </div>
  )
}

/* -- Share Toast ---------------------------------------------------------- */

function ShareToast({ message }) {
  return (
    <motion.div
      variants={toastVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50
                 glass-card rounded-xl px-4 py-2.5 shadow-lg
                 text-sm font-medium text-content-primary dark:text-content-inverse"
    >
      {message}
    </motion.div>
  )
}

/* == Main NewsTab Component =============================================== */

export default function NewsTab({ targetRole, currentRole }) {
  const [articles, setArticles] = useState({
    trending: [],
    target_role: [],
    current_role: [],
    skills: [],
  })
  const [activeCategory, setActiveCategory] = useState('all')
  const [savedIds, setSavedIds] = useState(new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [shareToast, setShareToast] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [fetchError, setFetchError] = useState(null)

  const toastTimeoutRef = useRef(null)
  const abortRef = useRef(null)

  /* -- Fetch news articles ------------------------------------------------ */

  const fetchNews = useCallback(
    async (showRefreshSpinner = false) => {
      // Abort any in-flight request
      if (abortRef.current) {
        abortRef.current.abort()
      }
      const controller = new AbortController()
      abortRef.current = controller

      if (showRefreshSpinner) {
        setIsRefreshing(true)
      } else {
        setIsLoading(true)
      }
      setFetchError(null)

      try {
        const params = new URLSearchParams()
        if (targetRole) params.set('target_role', targetRole)
        if (currentRole) params.set('current_role', currentRole)

        const response = await fetch(`/api/news?${params.toString()}`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}))
          throw new Error(
            errData.detail || `Failed to fetch news (${response.status})`
          )
        }

        const data = await response.json()

        setArticles({
          trending: Array.isArray(data.trending) ? data.trending : [],
          target_role: Array.isArray(data.target_role) ? data.target_role : [],
          current_role: Array.isArray(data.current_role)
            ? data.current_role
            : [],
          skills: Array.isArray(data.skills) ? data.skills : [],
        })
        setLastUpdated(new Date())
      } catch (err) {
        if (err.name === 'AbortError') return
        console.error('News fetch error:', err)
        setFetchError(err.message || 'Failed to load news')
      } finally {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    },
    [targetRole, currentRole]
  )

  /* -- Fetch saved articles ----------------------------------------------- */

  const fetchSaved = useCallback(async () => {
    try {
      const response = await fetch('/api/news/saved')
      if (!response.ok) return
      const data = await response.json()
      const ids = Array.isArray(data)
        ? data.map((a) => a.id || a.article_id).filter(Boolean)
        : []
      setSavedIds(new Set(ids))
    } catch (err) {
      console.error('Failed to load saved articles:', err)
    }
  }, [])

  /* -- Initial load ------------------------------------------------------- */

  useEffect(() => {
    fetchNews()
    fetchSaved()

    return () => {
      if (abortRef.current) abortRef.current.abort()
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current)
    }
  }, [fetchNews, fetchSaved])

  /* -- Toggle save -------------------------------------------------------- */

  const handleToggleSave = useCallback(
    async (article) => {
      if (!article || !article.id) return

      const articleId = article.id
      const wasSaved = savedIds.has(articleId)

      // Optimistic update
      setSavedIds((prev) => {
        const next = new Set(prev)
        if (wasSaved) {
          next.delete(articleId)
        } else {
          next.add(articleId)
        }
        return next
      })

      try {
        const response = await fetch('/api/news/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            article_id: articleId,
            article,
          }),
        })

        if (!response.ok) {
          throw new Error('Save request failed')
        }
      } catch (err) {
        console.error('Save article error:', err)
        // Revert on failure
        setSavedIds((prev) => {
          const next = new Set(prev)
          if (wasSaved) {
            next.add(articleId)
          } else {
            next.delete(articleId)
          }
          return next
        })
      }
    },
    [savedIds]
  )

  /* -- Share -------------------------------------------------------------- */

  const showToast = useCallback((message) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current)
    setShareToast(message)
    toastTimeoutRef.current = setTimeout(() => {
      setShareToast(null)
    }, 2000)
  }, [])

  const handleShare = useCallback(
    async (article) => {
      const shareData = {
        title: article.title || 'Career News',
        text: article.summary || article.title || '',
        url: article.url || article.link || '',
      }

      if (navigator.share) {
        try {
          await navigator.share(shareData)
        } catch (err) {
          // User cancelled or share failed -- only fallback on real errors
          if (err.name !== 'AbortError') {
            await fallbackCopy(shareData.url)
          }
        }
      } else {
        await fallbackCopy(shareData.url)
      }
    },
    [showToast]
  )

  async function fallbackCopy(url) {
    if (!url) {
      showToast('No link available to copy')
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      showToast('Link copied to clipboard!')
    } catch {
      showToast('Could not copy link')
    }
  }

  /* -- Filtering ---------------------------------------------------------- */

  const getFilteredArticles = useCallback(() => {
    if (activeCategory === 'all') {
      const merged = [
        ...articles.trending,
        ...articles.target_role,
        ...articles.current_role,
        ...articles.skills,
      ]
      return deduplicateArticles(merged).sort((a, b) => {
        const da = new Date(a.published_at || a.date || 0)
        const db = new Date(b.published_at || b.date || 0)
        return db - da
      })
    }
    return articles[activeCategory] || []
  }, [activeCategory, articles])

  const getCategoryCounts = useCallback(() => {
    const allMerged = deduplicateArticles([
      ...articles.trending,
      ...articles.target_role,
      ...articles.current_role,
      ...articles.skills,
    ])
    return {
      all: allMerged.length,
      trending: articles.trending.length,
      target_role: articles.target_role.length,
      current_role: articles.current_role.length,
      skills: articles.skills.length,
    }
  }, [articles])

  const filteredArticles = getFilteredArticles()
  const categoryCounts = getCategoryCounts()

  /* -- Last updated text -------------------------------------------------- */

  const lastUpdatedText = (() => {
    if (!lastUpdated) return ''
    const diffMins = Math.floor((new Date() - lastUpdated) / 60000)
    if (diffMins < 1) return 'Updated just now'
    if (diffMins === 1) return 'Updated 1 minute ago'
    return `Updated ${diffMins} minutes ago`
  })()

  /* -- Render ------------------------------------------------------------- */

  return (
    <div className="w-full px-2 sm:px-6 lg:px-8 py-6 pb-20">
      {/* Header row */}
      <div className="max-w-3xl mx-auto px-2 sm:px-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-content-primary dark:text-content-inverse">
              Career News
            </h2>
            <p className="text-sm text-content-tertiary dark:text-gray-500 mt-0.5">
              {targetRole
                ? `Curated for your path to ${targetRole}`
                : 'Stay updated with the latest career insights'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {lastUpdatedText && (
              <span className="text-xs text-content-tertiary dark:text-gray-500 hidden sm:inline">
                {lastUpdatedText}
              </span>
            )}
            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => fetchNews(true)}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl glass-subtle
                         text-sm font-medium text-content-secondary dark:text-gray-300
                         hover:text-primary-600 dark:hover:text-primary-400
                         transition-colors disabled:opacity-50"
              aria-label="Refresh news"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </motion.button>
          </div>
        </div>

        {/* Category filter tabs */}
        <div className="mb-6 -mx-2 sm:-mx-0 px-2 sm:px-0 overflow-x-auto scrollbar-hide">
          <div className="flex items-center gap-2 min-w-max">
            {CATEGORIES.map(({ id, label, Icon }) => {
              const isActive = activeCategory === id
              const count = categoryCounts[id] || 0

              return (
                <motion.button
                  key={id}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setActiveCategory(id)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm
                              whitespace-nowrap transition-all duration-200 ${
                                isActive
                                  ? 'bg-primary-600 text-white shadow-md font-semibold'
                                  : 'bg-white dark:bg-dark-elevated text-content-secondary dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.06] font-medium'
                              }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                  {count > 0 && (
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full leading-none ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-black/[0.06] dark:bg-white/[0.1] text-content-tertiary dark:text-gray-400'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </motion.button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Error state */}
      {fetchError && !isLoading && (
        <div className="max-w-3xl mx-auto px-2 sm:px-0">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-2xl p-5 mb-6 border border-red-200/50 dark:border-red-500/20"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center flex-shrink-0">
                <Newspaper className="w-5 h-5 text-red-500" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-content-primary dark:text-content-inverse">
                  Could not load news
                </p>
                <p className="text-xs text-content-tertiary dark:text-gray-500 mt-0.5">
                  {fetchError}
                </p>
              </div>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => fetchNews(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium
                           text-primary-600 dark:text-primary-400
                           hover:bg-primary-500/10 dark:hover:bg-primary-400/15
                           transition-colors"
              >
                Retry
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Loading skeleton - magazine card style */}
      {isLoading && (
        <div className="max-w-3xl mx-auto space-y-6 px-2 sm:px-0">
          {[0, 1, 2].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {/* "For Your Target Role" placeholder when no analysis done */}
      {!isLoading &&
        !fetchError &&
        activeCategory === 'target_role' &&
        !targetRole && <TargetRolePlaceholder />}

      {/* News list - magazine layout */}
      {!isLoading &&
        !fetchError &&
        filteredArticles.length > 0 &&
        !(activeCategory === 'target_role' && !targetRole) && (
          <div className="max-w-3xl mx-auto space-y-6 px-2 sm:px-0">
            {filteredArticles.map((article, i) => (
              <NewsCard
                key={article.id || i}
                article={article}
                index={i}
                isSaved={savedIds.has(article.id)}
                onToggleSave={handleToggleSave}
                onShare={handleShare}
              />
            ))}
          </div>
        )}

      {/* Empty state */}
      {!isLoading &&
        !fetchError &&
        filteredArticles.length === 0 &&
        !(activeCategory === 'target_role' && !targetRole) && (
          <EmptyState category={activeCategory} />
        )}

      {/* Refreshing overlay indicator */}
      <AnimatePresence>
        {isRefreshing && !isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-40
                       glass-card rounded-full px-4 py-2 shadow-lg
                       flex items-center gap-2"
          >
            <Loader2 className="w-4 h-4 text-primary-500 animate-spin" />
            <span className="text-xs font-medium text-content-secondary dark:text-gray-300">
              Refreshing...
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Share toast */}
      <AnimatePresence>
        {shareToast && <ShareToast message={shareToast} />}
      </AnimatePresence>
    </div>
  )
}
