import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion'
import {
  Upload,
  FileText,
  FileCheck,
  Target,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
  ArrowLeft,
  Sparkles,
  Loader2,
} from 'lucide-react'

/* ─── Animation variants ────────────────────────────────────────── */

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
}

/* ─── Score color config ────────────────────────────────────────── */

function getScoreConfig(score) {
  if (score < 50)
    return {
      gradient: ['#EF4444', '#DC2626'],
      glow: 'rgba(239, 68, 68, 0.25)',
      textClass: 'text-red-600 dark:text-red-400',
      bgClass: 'bg-red-50 dark:bg-red-500/10',
      label: 'Needs Work',
    }
  if (score <= 75)
    return {
      gradient: ['#F59E0B', '#D97706'],
      glow: 'rgba(245, 158, 11, 0.25)',
      textClass: 'text-amber-600 dark:text-amber-400',
      bgClass: 'bg-amber-50 dark:bg-amber-500/10',
      label: 'Getting There',
    }
  return {
    gradient: ['#10B981', '#059669'],
    glow: 'rgba(16, 185, 129, 0.25)',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-50 dark:bg-emerald-500/10',
    label: 'Strong',
  }
}

/* ─── Compact circular score ────────────────────────────────────── */

function ScoreCircle({ score = 0, label, size = 80, strokeWidth = 6 }) {
  const normalizedScore = Math.min(100, Math.max(0, Math.round(score)))
  const config = getScoreConfig(normalizedScore)

  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius

  const motionVal = useMotionValue(0)
  const rounded = useTransform(motionVal, (v) => Math.round(v))
  const [displayNum, setDisplayNum] = useState(0)
  const [offset, setOffset] = useState(circumference)

  const gradientId = `resume-score-${label?.replace(/\s/g, '-')}-${normalizedScore}`

  useEffect(() => {
    const controls = animate(motionVal, normalizedScore, {
      duration: 1.4,
      ease: 'easeOut',
    })
    const unsubscribe = rounded.on('change', (v) => setDisplayNum(v))
    const timer = setTimeout(() => {
      setOffset(circumference - (normalizedScore / 100) * circumference)
    }, 100)
    return () => {
      controls.stop()
      unsubscribe()
      clearTimeout(timer)
    }
  }, [normalizedScore, circumference, motionVal, rounded])

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          className="transform -rotate-90"
          viewBox={`0 0 ${size} ${size}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={config.gradient[0]} />
              <stop offset="100%" stopColor={config.gradient[1]} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className="stroke-gray-200 dark:stroke-gray-700/60"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{
              transition: 'stroke-dashoffset 1.4s cubic-bezier(0.25, 0.1, 0.25, 1)',
              filter: `drop-shadow(0 0 6px ${config.glow})`,
            }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.span
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.3, type: 'spring', stiffness: 180, damping: 14 }}
            className={`text-xl font-bold ${config.textClass}`}
          >
            {displayNum}
          </motion.span>
        </div>
      </div>
      <span className="text-xs font-medium text-content-tertiary dark:text-gray-500">
        {label}
      </span>
    </div>
  )
}

/* ─── Overall score (larger) ────────────────────────────────────── */

function OverallScore({ score = 0 }) {
  const normalizedScore = Math.min(100, Math.max(0, Math.round(score)))
  const config = getScoreConfig(normalizedScore)

  const motionVal = useMotionValue(0)
  const rounded = useTransform(motionVal, (v) => Math.round(v))
  const [displayNum, setDisplayNum] = useState(0)

  useEffect(() => {
    const controls = animate(motionVal, normalizedScore, {
      duration: 1.4,
      ease: 'easeOut',
    })
    const unsubscribe = rounded.on('change', (v) => setDisplayNum(v))
    return () => {
      controls.stop()
      unsubscribe()
    }
  }, [normalizedScore, motionVal, rounded])

  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ delay: 0.15, type: 'spring', stiffness: 160, damping: 16 }}
      className={`flex flex-col items-center justify-center rounded-2xl px-6 py-4 ${config.bgClass}`}
    >
      <span className={`text-4xl font-extrabold ${config.textClass}`}>
        {displayNum}
      </span>
      <span className="text-[11px] font-medium text-content-tertiary dark:text-gray-500 mt-0.5">
        Overall
      </span>
      <span className={`text-xs font-semibold mt-0.5 ${config.textClass}`}>
        {config.label}
      </span>
    </motion.div>
  )
}

/* ─── Section status icon ───────────────────────────────────────── */

function SectionStatusIcon({ status }) {
  if (status === 'good')
    return <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 dark:text-emerald-400 flex-shrink-0" />
  if (status === 'warning')
    return <AlertTriangle className="w-4.5 h-4.5 text-amber-500 dark:text-amber-400 flex-shrink-0" />
  return <XCircle className="w-4.5 h-4.5 text-red-500 dark:text-red-400 flex-shrink-0" />
}

/* ─── Severity badge ────────────────────────────────────────────── */

function SeverityBadge({ severity }) {
  const map = {
    critical: 'badge-red',
    warning: 'badge-orange',
    info: 'badge-blue',
  }
  return (
    <span className={map[severity] || 'badge-neutral'}>
      {severity}
    </span>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   Main component
   ═══════════════════════════════════════════════════════════════════ */

export default function ResumeReviewTab({ sharedResumeText, sharedTargetRole }) {
  /* ── State ─────────────────────────────────────────────────────── */
  const [uploadMode, setUploadMode] = useState(sharedResumeText ? 'paste' : 'upload') // upload | paste
  const [file, setFile] = useState(null)
  const [fileName, setFileName] = useState('')
  const [resumeText, setResumeText] = useState(sharedResumeText || '')
  const [targetRole, setTargetRole] = useState(sharedTargetRole || '')
  const [wordCount, setWordCount] = useState(0)
  const [evalResult, setEvalResult] = useState(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [error, setError] = useState(null)
  const [isDragOver, setIsDragOver] = useState(false)

  const fileInputRef = useRef(null)
  const dropZoneRef = useRef(null)

  /* ── File upload handler ───────────────────────────────────────── */

  const handleFileUpload = useCallback(async (selectedFile) => {
    if (!selectedFile) return

    const ext = selectedFile.name.split('.').pop().toLowerCase()
    if (!['pdf', 'docx'].includes(ext)) {
      setError('Please upload a PDF or DOCX file')
      return
    }

    setError(null)
    setIsUploading(true)

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)

      const res = await fetch('/api/upload-resume', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        throw new Error(`Upload failed (${res.status})`)
      }

      const data = await res.json()
      setResumeText(data.resume_text)
      setFileName(data.filename)
      setWordCount(data.word_count)
      setFile(selectedFile)
      setUploadMode('upload')
    } catch (err) {
      setError(err.message || 'Failed to upload resume. Please try again.')
    } finally {
      setIsUploading(false)
    }
  }, [])

  /* ── Drag events ───────────────────────────────────────────────── */

  const handleDragOver = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    if (dropZoneRef.current && !dropZoneRef.current.contains(e.relatedTarget)) {
      setIsDragOver(false)
    }
  }, [])

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault()
      e.stopPropagation()
      setIsDragOver(false)
      const droppedFile = e.dataTransfer?.files?.[0]
      if (droppedFile) {
        handleFileUpload(droppedFile)
      }
    },
    [handleFileUpload],
  )

  /* ── File input change ─────────────────────────────────────────── */

  const handleFileInputChange = useCallback(
    (e) => {
      handleFileUpload(e.target.files?.[0])
    },
    [handleFileUpload],
  )

  /* ── Evaluate resume ───────────────────────────────────────────── */

  const handleEvaluate = async () => {
    const text = resumeText.trim()
    if (!text) {
      setError('Please upload a resume or paste your resume text first.')
      return
    }

    setError(null)
    setIsEvaluating(true)

    try {
      const res = await fetch('/api/evaluate-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resume_text: text,
          target_role: targetRole.trim() || undefined,
        }),
      })

      if (!res.ok) {
        throw new Error(`Evaluation failed (${res.status})`)
      }

      const data = await res.json()
      setEvalResult(data)
    } catch (err) {
      setError(err.message || 'Failed to evaluate resume. Please try again.')
    } finally {
      setIsEvaluating(false)
    }
  }

  /* ── Reset ─────────────────────────────────────────────────────── */

  const handleReset = () => {
    setFile(null)
    setFileName('')
    setResumeText('')
    setTargetRole('')
    setWordCount(0)
    setEvalResult(null)
    setError(null)
    setUploadMode('upload')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  /* ── Derived ───────────────────────────────────────────────────── */

  const hasResumeContent = resumeText.trim().length > 0
  const pasteWordCount = uploadMode === 'paste' ? resumeText.trim().split(/\s+/).filter(Boolean).length : 0

  /* ═════════════════════════════════════════════════════════════════
     Phase 2: Results
     ═════════════════════════════════════════════════════════════════ */

  if (evalResult) {
    const {
      ats_score = 0,
      format_score = 0,
      content_score = 0,
      overall_score = 0,
      sections = [],
      issues = [],
      suggestions = [],
      missing_keywords = [],
    } = evalResult

    return (
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {/* Back button */}
        <motion.button
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3 }}
          onClick={handleReset}
          className="btn-glass flex items-center gap-2 mb-6 text-sm text-content-secondary dark:text-gray-400 hover:text-content-primary dark:hover:text-gray-200"
        >
          <ArrowLeft className="w-4 h-4" />
          Upload Another Resume
        </motion.button>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-6"
        >
          {/* ── Score dashboard ─────────────────────────────────────── */}
          <motion.div variants={itemVariants} className="glass-card p-6 sm:p-8">
            <div className="flex items-center gap-2 mb-6">
              <Sparkles className="w-5 h-5 text-primary-500" />
              <h2 className="text-lg font-semibold text-content-primary dark:text-content-inverse">
                Resume Score
              </h2>
              {fileName && (
                <span className="badge-blue ml-auto text-xs hidden sm:inline-flex">
                  <FileCheck className="w-3 h-3" />
                  {fileName}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 items-center">
              <div className="col-span-2 sm:col-span-1 flex justify-center">
                <OverallScore score={overall_score} />
              </div>
              <div className="glass-subtle rounded-2xl p-4 flex justify-center">
                <ScoreCircle score={ats_score} label="ATS Score" />
              </div>
              <div className="glass-subtle rounded-2xl p-4 flex justify-center">
                <ScoreCircle score={format_score} label="Format" />
              </div>
              <div className="glass-subtle rounded-2xl p-4 flex justify-center">
                <ScoreCircle score={content_score} label="Content" />
              </div>
            </div>
          </motion.div>

          {/* ── Section analysis ────────────────────────────────────── */}
          {sections.length > 0 && (
            <motion.div variants={itemVariants}>
              <h3 className="text-sm font-semibold text-content-secondary dark:text-gray-400 uppercase tracking-wider mb-3 px-1">
                Section Analysis
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sections.map((section, idx) => (
                  <motion.div
                    key={section.name || idx}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 + idx * 0.05, duration: 0.3 }}
                    className="glass-subtle rounded-2xl p-4"
                  >
                    <div className="flex items-start gap-2.5">
                      <SectionStatusIcon status={section.status} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                          {section.name}
                        </p>
                        <p className="text-xs text-content-tertiary dark:text-gray-500 mt-1 leading-relaxed">
                          {section.feedback}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {/* ── Issues & Suggestions ───────────────────────────────── */}
          {(issues.length > 0 || suggestions.length > 0) && (
            <motion.div variants={itemVariants}>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Issues */}
                {issues.length > 0 && (
                  <div className="glass-card p-5 sm:p-6">
                    <div className="flex items-center gap-2 mb-4">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      <h3 className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                        Issues Found
                      </h3>
                      <span className="badge-orange ml-auto">{issues.length}</span>
                    </div>
                    <div className="space-y-2.5">
                      {issues.map((issue, idx) => (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.4 + idx * 0.05 }}
                          className="glass-subtle rounded-xl p-3 flex items-start gap-2.5"
                        >
                          <SeverityBadge severity={issue.severity} />
                          <p className="text-xs text-content-secondary dark:text-gray-400 leading-relaxed flex-1">
                            {issue.message}
                          </p>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Suggestions */}
                {suggestions.length > 0 && (
                  <div className="glass-card p-5 sm:p-6">
                    <div className="flex items-center gap-2 mb-4">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <h3 className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                        Suggestions
                      </h3>
                      <span className="badge-green ml-auto">{suggestions.length}</span>
                    </div>
                    <div className="space-y-2.5">
                      {suggestions.map((suggestion, idx) => (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.4 + idx * 0.05 }}
                          className="glass-subtle rounded-xl p-3 flex items-start gap-2.5"
                        >
                          <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-500/15 flex items-center justify-center">
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              {idx + 1}
                            </span>
                          </span>
                          <p className="text-xs text-content-secondary dark:text-gray-400 leading-relaxed flex-1">
                            {typeof suggestion === 'string' ? suggestion : suggestion.message}
                          </p>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ── Missing keywords ────────────────────────────────────── */}
          {missing_keywords.length > 0 && (
            <motion.div variants={itemVariants} className="glass-card p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-4">
                <Target className="w-4 h-4 text-primary-500" />
                <h3 className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                  Missing Keywords
                </h3>
                {targetRole && (
                  <span className="badge-blue ml-auto text-xs">
                    for {targetRole}
                  </span>
                )}
              </div>
              <p className="text-xs text-content-tertiary dark:text-gray-500 mb-3">
                Consider adding these keywords to improve your resume's relevance.
              </p>
              <div className="flex flex-wrap gap-2">
                {missing_keywords.map((keyword, idx) => (
                  <motion.span
                    key={idx}
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.5 + idx * 0.03 }}
                    className="badge-red"
                  >
                    {keyword}
                  </motion.span>
                ))}
              </div>
            </motion.div>
          )}
        </motion.div>
      </div>
    )
  }

  /* ═════════════════════════════════════════════════════════════════
     Phase 1: Upload
     ═════════════════════════════════════════════════════════════════ */

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      <div className="max-w-3xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="glass-card p-6 sm:p-8"
        >
          {/* Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary-50 dark:bg-primary-500/10 mb-3">
              <FileText className="w-6 h-6 text-primary-500" />
            </div>
            <h2 className="text-xl font-bold text-content-primary dark:text-content-inverse">
              Resume Review
            </h2>
            <p className="text-sm text-content-tertiary dark:text-gray-500 mt-1">
              Upload your resume for an AI-powered evaluation
            </p>
          </div>

          {/* ── Drag & drop zone ──────────────────────────────────── */}
          <div
            ref={dropZoneRef}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !isUploading && fileInputRef.current?.click()}
            className={`
              relative rounded-3xl border-2 border-dashed p-8 sm:p-12 text-center cursor-pointer
              transition-colors duration-200
              ${
                isDragOver
                  ? 'border-primary-500 bg-primary-50/50 dark:bg-primary-500/5'
                  : 'border-surface-border dark:border-dark-border hover:border-primary-400 dark:hover:border-primary-400'
              }
              ${isUploading ? 'pointer-events-none opacity-60' : ''}
            `}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <AnimatePresence mode="wait">
              {isUploading ? (
                <motion.div
                  key="uploading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-3"
                >
                  <Loader2 className="w-10 h-10 text-primary-500 animate-spin" />
                  <p className="text-sm font-medium text-content-secondary dark:text-gray-400">
                    Processing your resume...
                  </p>
                </motion.div>
              ) : fileName ? (
                <motion.div
                  key="uploaded"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-3"
                >
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center">
                    <FileCheck className="w-6 h-6 text-emerald-500" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                      {fileName}
                    </p>
                    <p className="text-xs text-content-tertiary dark:text-gray-500 mt-0.5">
                      {wordCount.toLocaleString()} words detected
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setFile(null)
                      setFileName('')
                      setResumeText('')
                      setWordCount(0)
                      if (fileInputRef.current) fileInputRef.current.value = ''
                    }}
                    className="text-xs text-primary-500 hover:text-primary-600 dark:hover:text-primary-400 font-medium mt-1"
                  >
                    Remove & upload different file
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-3"
                >
                  <div className="w-14 h-14 rounded-2xl bg-primary-50 dark:bg-primary-500/10 flex items-center justify-center">
                    <Upload className="w-7 h-7 text-primary-500" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                      Drag & drop your resume here
                    </p>
                    <p className="text-xs text-content-tertiary dark:text-gray-500 mt-1">or</p>
                  </div>
                  <span className="btn-glass text-sm font-medium text-primary-600 dark:text-primary-400">
                    Browse Files
                  </span>
                  <p className="text-[11px] text-content-tertiary dark:text-gray-500">
                    Supports PDF and DOCX
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── OR divider ────────────────────────────────────────── */}
          <div className="flex items-center gap-4 my-6">
            <div className="flex-1 h-px bg-surface-border dark:bg-dark-border" />
            <span className="text-xs font-medium text-content-tertiary dark:text-gray-500 uppercase tracking-wider">
              or
            </span>
            <div className="flex-1 h-px bg-surface-border dark:bg-dark-border" />
          </div>

          {/* ── Paste text area ───────────────────────────────────── */}
          <div>
            <label className="block text-xs font-medium text-content-secondary dark:text-gray-400 mb-1.5">
              Paste your resume text
            </label>
            <textarea
              value={uploadMode === 'paste' ? resumeText : (fileName ? '' : resumeText)}
              onChange={(e) => {
                setUploadMode('paste')
                setResumeText(e.target.value)
                setFile(null)
                setFileName('')
                setWordCount(0)
                if (fileInputRef.current) fileInputRef.current.value = ''
              }}
              placeholder="Paste your resume content here..."
              rows={6}
              disabled={!!fileName}
              className={`input-glass resize-none text-sm leading-relaxed ${
                fileName ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            />
            {uploadMode === 'paste' && pasteWordCount > 0 && (
              <p className="text-[11px] text-content-tertiary dark:text-gray-500 mt-1">
                {pasteWordCount.toLocaleString()} words
              </p>
            )}
          </div>

          {/* ── Target role ───────────────────────────────────────── */}
          <div className="mt-4">
            <label className="flex items-center gap-1.5 text-xs font-medium text-content-secondary dark:text-gray-400 mb-1.5">
              <Target className="w-3.5 h-3.5" />
              Target Role
              <span className="text-content-tertiary dark:text-gray-600">(optional)</span>
            </label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Senior Frontend Engineer"
              className="input-glass text-sm"
            />
            <p className="text-[11px] text-content-tertiary dark:text-gray-500 mt-1">
              Helps identify missing keywords for your target position
            </p>
          </div>

          {/* ── Error ─────────────────────────────────────────────── */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-4 overflow-hidden"
              >
                <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20">
                  <Info className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Evaluate button ────────────────────────────────────── */}
          <div className="mt-6">
            <button
              onClick={handleEvaluate}
              disabled={isEvaluating || (!hasResumeContent && !fileName)}
              className={`btn-primary w-full flex items-center justify-center gap-2 text-sm ${
                isEvaluating || (!hasResumeContent && !fileName)
                  ? 'opacity-50 cursor-not-allowed'
                  : ''
              }`}
            >
              {isEvaluating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Evaluating...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Evaluate My Resume
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
