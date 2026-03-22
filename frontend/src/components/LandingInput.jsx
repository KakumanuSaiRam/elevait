import { useState, useRef, useCallback, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  FileText, User, Briefcase, MapPin, Sparkles,
  Target, ArrowRight, ArrowLeft, X, AlertCircle,
  Upload, FileCheck, ChevronRight, Pencil, Plus
} from 'lucide-react'

/* -- Popular role suggestions ------------------------------------------------ */
const POPULAR_ROLES = [
  'AI Engineer',
  'Product Manager',
  'Data Scientist',
  'Full Stack Developer',
  'ML Engineer',
  'DevOps Engineer',
]

/* -- Step indicator dots ----------------------------------------------------- */
function StepIndicator({ current, total }) {
  return (
    <div className="flex items-center gap-2 justify-center mb-8">
      {Array.from({ length: total }, (_, i) => {
        const step = i + 1
        const isActive = step === current
        const isDone = step < current
        return (
          <div key={step} className="flex items-center gap-2">
            {i > 0 && (
              <div className={`w-8 h-px transition-colors duration-300 ${
                isDone ? 'bg-primary-400 dark:bg-primary-500' : 'bg-surface-border dark:bg-dark-border-subtle'
              }`} />
            )}
            <motion.div
              animate={{
                scale: isActive ? 1 : 0.85,
                backgroundColor: isDone
                  ? 'rgb(59, 130, 246)'
                  : isActive
                  ? 'rgb(59, 130, 246)'
                  : 'rgba(148, 163, 184, 0.2)',
              }}
              transition={{ duration: 0.3 }}
              className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
            >
              <span className={isDone || isActive ? 'text-white' : 'text-content-tertiary dark:text-gray-500'}>
                {step}
              </span>
            </motion.div>
          </div>
        )
      })}
    </div>
  )
}

/* -- Slide/fade transition variants ----------------------------------------- */
const slideVariants = {
  enter: (direction) => ({
    x: direction > 0 ? 60 : -60,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction) => ({
    x: direction > 0 ? -60 : 60,
    opacity: 0,
  }),
}

/* -- Main component --------------------------------------------------------- */
export default function LandingInput({ onAnalyze, error, onClearError, sharedResumeText, sharedTargetRole }) {
  /* --- Wizard state --- */
  const [wizardStep, setWizardStep] = useState(1)
  const [direction, setDirection] = useState(1) // 1 = forward, -1 = back

  /* --- Step 1: Target role --- */
  const [targetRole, setTargetRole] = useState(sharedTargetRole || '')

  /* --- Step 2: Resume input --- */
  const [resumeMode, setResumeMode] = useState(null) // 'upload' | 'paste' | 'quick'
  const [resumeText, setResumeText] = useState(sharedResumeText || '')

  /* Quick profile fields */
  const [currentRole, setCurrentRole] = useState('')
  const [yearsExperience, setYearsExperience] = useState('')
  const [skills, setSkills] = useState('')

  /* --- Step 3: Optional enrichment --- */
  const [showEnrichment, setShowEnrichment] = useState(false)
  const [location, setLocation] = useState('')
  const [targetJd, setTargetJd] = useState('')

  /* --- Upload state --- */
  const [file, setFile] = useState(null)
  const [uploadedFileName, setUploadedFileName] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [wordCount, setWordCount] = useState(0)
  const [isDragOver, setIsDragOver] = useState(false)

  /* --- Submission state --- */
  const [isSubmitting, setIsSubmitting] = useState(false)

  const fileInputRef = useRef(null)
  const dropZoneRef = useRef(null)
  const roleInputRef = useRef(null)

  /* Auto-focus the role input on mount */
  useEffect(() => {
    if (wizardStep === 1 && roleInputRef.current) {
      roleInputRef.current.focus()
    }
  }, [wizardStep])

  /* --- Navigation helpers --- */
  const goToStep = (step) => {
    setDirection(step > wizardStep ? 1 : -1)
    setWizardStep(step)
  }

  const handleRoleContinue = () => {
    if (targetRole.trim()) {
      goToStep(2)
    }
  }

  const handleRoleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleRoleContinue()
    }
  }

  const handlePillClick = (role) => {
    setTargetRole(role)
    setDirection(1)
    setWizardStep(2)
  }

  /* --- Can submit check --- */
  const canSubmit = targetRole.trim() && (
    resumeMode === 'paste' ? resumeText.trim() :
    resumeMode === 'upload' ? resumeText.trim() :
    resumeMode === 'quick' ? (currentRole.trim() && skills.trim()) :
    false
  )

  /* -- File upload handler -------------------------------------------------- */
  const handleFileUpload = useCallback(async (selectedFile) => {
    if (!selectedFile) return

    const ext = selectedFile.name.split('.').pop().toLowerCase()
    if (!['pdf', 'docx'].includes(ext)) {
      setUploadError('Please upload a PDF or DOCX file')
      return
    }

    setUploadError('')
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
      setUploadedFileName(data.filename || selectedFile.name)
      setWordCount(data.word_count || 0)
      setFile(selectedFile)
    } catch (err) {
      setUploadError(err.message || 'Failed to upload resume. Please try again.')
    } finally {
      setIsUploading(false)
    }
  }, [])

  /* -- Drag events ---------------------------------------------------------- */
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

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
    const droppedFile = e.dataTransfer?.files?.[0]
    if (droppedFile) {
      handleFileUpload(droppedFile)
    }
  }, [handleFileUpload])

  const handleFileInputChange = useCallback((e) => {
    handleFileUpload(e.target.files?.[0])
  }, [handleFileUpload])

  const handleRemoveFile = () => {
    setFile(null)
    setUploadedFileName('')
    setResumeText('')
    setWordCount(0)
    setUploadError('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  /* -- Submit --------------------------------------------------------------- */
  const handleSubmit = () => {
    if (!canSubmit || isSubmitting) return
    setIsSubmitting(true)

    const payload = {
      targetRole: targetRole.trim(),
      location: location.trim() || undefined,
      targetJd: targetJd.trim() || undefined,
    }

    if (resumeMode === 'paste' || resumeMode === 'upload') {
      payload.resumeText = resumeText.trim()
    } else {
      payload.quickProfile = {
        current_role: currentRole.trim(),
        years_experience: parseInt(yearsExperience) || 0,
        top_skills: skills.split(',').map(s => s.trim()).filter(Boolean),
      }
    }

    onAnalyze(payload)
  }

  /* -- Resume mode cards config --------------------------------------------- */
  const resumeCards = [
    { id: 'upload', icon: Upload, title: 'Upload Resume', subtitle: 'PDF or DOCX' },
    { id: 'paste', icon: FileText, title: 'Paste Resume', subtitle: 'Copy & paste your resume text' },
    { id: 'quick', icon: User, title: 'Quick Profile', subtitle: 'Enter role + skills manually' },
  ]

  /* ========================================================================= */
  return (
    <div className="min-h-[calc(100vh-73px)] flex flex-col items-center justify-center px-4 py-16 relative">

      {/* Floating decorative orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          animate={{ y: [-30, 30, -30], x: [-10, 10, -10] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-[15%] left-[10%] w-64 h-64 rounded-full opacity-[0.04] dark:opacity-[0.06]"
          style={{ background: 'radial-gradient(circle, #3B82F6 0%, transparent 70%)' }}
        />
        <motion.div
          animate={{ y: [20, -20, 20], x: [10, -10, 10] }}
          transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-[30%] right-[8%] w-48 h-48 rounded-full opacity-[0.04] dark:opacity-[0.06]"
          style={{ background: 'radial-gradient(circle, #22D3EE 0%, transparent 70%)' }}
        />
        <motion.div
          animate={{ y: [-15, 25, -15] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-[20%] left-[20%] w-56 h-56 rounded-full opacity-[0.03] dark:opacity-[0.05]"
          style={{ background: 'radial-gradient(circle, #3B82F6 0%, #22D3EE 40%, transparent 70%)' }}
        />
      </div>

      {/* Error Banner */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -10, height: 0 }}
            className="w-full max-w-2xl mb-4 relative z-10"
          >
            <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20">
              <AlertCircle className="w-5 h-5 text-red-500 dark:text-red-400 flex-shrink-0" />
              <p className="text-sm text-red-700 dark:text-red-300 flex-1">{error}</p>
              <button onClick={onClearError} className="text-red-400 hover:text-red-500 dark:hover:text-red-300 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Wizard Card */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
        className="w-full max-w-2xl relative z-10"
      >
        <div className="glass-elevated rounded-3xl p-6 sm:p-8">

          {/* Step Indicator */}
          <StepIndicator current={wizardStep} total={3} />

          {/* Wizard Steps */}
          <AnimatePresence mode="wait" custom={direction}>

            {/* ============================================================== */}
            {/* Step 1: Target Role                                            */}
            {/* ============================================================== */}
            {wizardStep === 1 && (
              <motion.div
                key="step-1"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.3, ease: 'easeInOut' }}
              >
                <div className="text-center mb-8">
                  <h2 className="text-2xl sm:text-3xl font-bold text-content-primary dark:text-content-inverse mb-2">
                    What role are you targeting?
                  </h2>
                  <p className="text-sm text-content-secondary dark:text-content-secondary">
                    This helps us find real job postings and analyze your fit
                  </p>
                </div>

                {/* Role input */}
                <div className="relative mb-3">
                  <Target className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-content-tertiary" />
                  <input
                    ref={roleInputRef}
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    onKeyDown={handleRoleKeyDown}
                    placeholder="e.g., Senior ML Engineer, AI Product Manager..."
                    className="input-glass w-full pl-12 pr-4 py-4 text-base rounded-2xl"
                  />
                </div>

                {/* Continue button */}
                <motion.button
                  whileHover={{ scale: targetRole.trim() ? 1.015 : 1 }}
                  whileTap={{ scale: targetRole.trim() ? 0.985 : 1 }}
                  onClick={handleRoleContinue}
                  disabled={!targetRole.trim()}
                  className={`w-full mt-4 py-3.5 px-6 rounded-2xl font-semibold text-base flex items-center justify-center gap-2.5 transition-all duration-300 ${
                    targetRole.trim()
                      ? 'bg-gradient-to-r from-primary-500 to-blue-600 text-white shadow-[0_4px_24px_rgba(59,130,246,0.35)] hover:shadow-[0_6px_32px_rgba(59,130,246,0.45)]'
                      : 'bg-gray-100 dark:bg-white/5 text-content-tertiary cursor-not-allowed !shadow-none'
                  }`}
                >
                  Continue
                  <ChevronRight className="w-5 h-5" />
                </motion.button>

                {/* Popular role pills */}
                <div className="mt-8">
                  <p className="text-xs text-content-tertiary dark:text-content-tertiary text-center mb-3">
                    Popular roles
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {POPULAR_ROLES.map((role) => (
                      <motion.button
                        key={role}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handlePillClick(role)}
                        className="glass-subtle px-4 py-2 rounded-full text-sm font-medium text-content-secondary dark:text-gray-300 hover:text-primary-600 dark:hover:text-primary-400 hover:border-primary-300 dark:hover:border-primary-500/30 transition-colors duration-200"
                      >
                        {role}
                      </motion.button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ============================================================== */}
            {/* Step 2: Resume Input                                           */}
            {/* ============================================================== */}
            {wizardStep === 2 && (
              <motion.div
                key="step-2"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.3, ease: 'easeInOut' }}
              >
                {/* Target role badge */}
                <div className="flex items-center justify-center gap-2 mb-6">
                  <span className="badge-blue text-sm">
                    Targeting: {targetRole}
                  </span>
                  <button
                    onClick={() => goToStep(1)}
                    className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    title="Edit target role"
                  >
                    <Pencil className="w-3.5 h-3.5 text-content-tertiary" />
                  </button>
                </div>

                <div className="text-center mb-6">
                  <h2 className="text-2xl sm:text-3xl font-bold text-content-primary dark:text-content-inverse mb-2">
                    How would you like to share your background?
                  </h2>
                </div>

                {/* Resume mode cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                  {resumeCards.map((card) => {
                    const isSelected = resumeMode === card.id
                    const hasSomeSelection = resumeMode !== null
                    return (
                      <motion.button
                        key={card.id}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setResumeMode(card.id)}
                        animate={{
                          opacity: hasSomeSelection && !isSelected ? 0.5 : 1,
                          scale: isSelected ? 1.03 : 1,
                        }}
                        transition={{ duration: 0.2 }}
                        className={`glass-card rounded-2xl p-4 text-center transition-all duration-300 cursor-pointer ${
                          isSelected
                            ? 'border-primary-400 dark:border-primary-500/40 shadow-[0_0_16px_rgba(59,130,246,0.15)]'
                            : 'hover:border-primary-200 dark:hover:border-primary-500/20'
                        }`}
                      >
                        <div className={`w-10 h-10 rounded-xl mx-auto mb-2.5 flex items-center justify-center transition-colors duration-300 ${
                          isSelected
                            ? 'bg-primary-100 dark:bg-primary-500/15'
                            : 'bg-gray-100 dark:bg-white/5'
                        }`}>
                          <card.icon className={`w-5 h-5 transition-colors duration-300 ${
                            isSelected ? 'text-primary-600 dark:text-primary-400' : 'text-content-tertiary'
                          }`} />
                        </div>
                        <p className="text-sm font-semibold text-content-primary dark:text-content-inverse mb-0.5">
                          {card.title}
                        </p>
                        <p className="text-xs text-content-tertiary">
                          {card.subtitle}
                        </p>
                      </motion.button>
                    )
                  })}
                </div>

                {/* Selected mode input */}
                <AnimatePresence mode="wait">

                  {/* Upload mode */}
                  {resumeMode === 'upload' && (
                    <motion.div
                      key="upload-input"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden"
                    >
                      {/* Hidden file input */}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.docx"
                        onChange={handleFileInputChange}
                        className="hidden"
                      />

                      {/* Drag & drop zone */}
                      <div
                        ref={dropZoneRef}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => !isUploading && !uploadedFileName && fileInputRef.current?.click()}
                        className={`
                          glass-subtle border-2 border-dashed rounded-2xl p-6 text-center
                          transition-all duration-200
                          ${isDragOver
                            ? 'border-primary-500 bg-primary-50/50 dark:bg-primary-500/10'
                            : 'border-surface-border dark:border-dark-border'
                          }
                          ${!uploadedFileName && !isUploading ? 'cursor-pointer hover:border-primary-400 dark:hover:border-primary-400' : ''}
                          ${isUploading ? 'pointer-events-none opacity-60' : ''}
                        `}
                      >
                        <AnimatePresence mode="wait">
                          {isUploading ? (
                            <motion.div
                              key="uploading"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="flex flex-col items-center gap-2"
                            >
                              <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-500/10 flex items-center justify-center">
                                <Upload className="w-5 h-5 text-primary-500 animate-pulse" />
                              </div>
                              <p className="text-sm font-medium text-content-secondary dark:text-gray-400">
                                Processing your resume...
                              </p>
                            </motion.div>
                          ) : uploadedFileName ? (
                            <motion.div
                              key="uploaded"
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0 }}
                              className="flex flex-col items-center gap-2"
                            >
                              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center">
                                <FileCheck className="w-5 h-5 text-emerald-500" />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                                  {uploadedFileName}
                                </p>
                                {wordCount > 0 && (
                                  <p className="text-xs text-content-tertiary dark:text-gray-500 mt-0.5">
                                    {wordCount.toLocaleString()} words detected
                                  </p>
                                )}
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleRemoveFile()
                                }}
                                className="flex items-center gap-1.5 text-xs text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 font-medium mt-1"
                              >
                                <X className="w-3.5 h-3.5" />
                                Remove file
                              </button>
                            </motion.div>
                          ) : (
                            <motion.div
                              key="empty"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="flex flex-col items-center gap-2"
                            >
                              <div className="w-12 h-12 rounded-2xl bg-primary-50 dark:bg-primary-500/10 flex items-center justify-center">
                                <Upload className="w-6 h-6 text-primary-500" />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                                  Drag & drop your resume
                                </p>
                                <p className="text-xs text-content-tertiary dark:text-gray-500 mt-1">or</p>
                              </div>
                              <span className="btn-glass text-sm font-medium text-primary-600 dark:text-primary-400 px-4 py-2 rounded-xl">
                                Browse Files
                              </span>
                              <p className="text-[11px] text-content-tertiary dark:text-gray-500">
                                Supports PDF and DOCX
                              </p>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* Upload error */}
                      <AnimatePresence>
                        {uploadError && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden mt-3"
                          >
                            <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20">
                              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                              <p className="text-xs text-red-600 dark:text-red-400 flex-1">{uploadError}</p>
                              <button onClick={() => setUploadError('')} className="text-red-400 hover:text-red-500">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )}

                  {/* Paste mode */}
                  {resumeMode === 'paste' && (
                    <motion.div
                      key="paste-input"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden"
                    >
                      <textarea
                        value={resumeText}
                        onChange={(e) => setResumeText(e.target.value)}
                        placeholder="Paste your resume text here, or describe your experience, skills, projects, and education..."
                        className="input-glass w-full min-h-[160px] resize-y text-sm leading-relaxed rounded-2xl"
                        rows={7}
                        autoFocus
                      />
                      <p className="mt-1.5 text-xs text-content-tertiary dark:text-content-tertiary">
                        Plain text works best. Include skills, projects, and years of experience.
                      </p>
                    </motion.div>
                  )}

                  {/* Quick profile mode */}
                  {resumeMode === 'quick' && (
                    <motion.div
                      key="quick-input"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-content-secondary dark:text-content-secondary mb-1.5">
                            Current Role
                          </label>
                          <div className="relative">
                            <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-tertiary" />
                            <input
                              type="text"
                              value={currentRole}
                              onChange={(e) => setCurrentRole(e.target.value)}
                              placeholder="e.g., Frontend Developer"
                              className="input-glass w-full pl-10 rounded-2xl"
                              autoFocus
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-content-secondary dark:text-content-secondary mb-1.5">
                            Years of Experience
                          </label>
                          <input
                            type="number"
                            value={yearsExperience}
                            onChange={(e) => setYearsExperience(e.target.value)}
                            placeholder="e.g., 3"
                            className="input-glass w-full rounded-2xl"
                            min="0"
                            max="50"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-content-secondary dark:text-content-secondary mb-1.5">
                          Key Skills
                        </label>
                        <textarea
                          value={skills}
                          onChange={(e) => setSkills(e.target.value)}
                          placeholder="e.g., React, TypeScript, Node.js, Python, AWS, SQL, REST APIs..."
                          className="input-glass w-full min-h-[80px] resize-y text-sm rounded-2xl"
                          rows={3}
                        />
                        <p className="mt-1.5 text-xs text-content-tertiary dark:text-content-tertiary">
                          Comma-separated list of your technical and soft skills
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Navigation: Back */}
                <div className="flex items-center justify-between mt-6">
                  <button
                    onClick={() => goToStep(1)}
                    className="flex items-center gap-1.5 text-sm font-medium text-content-secondary hover:text-content-primary dark:hover:text-gray-200 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>

                  {/* Continue to step 3 */}
                  {resumeMode && (
                    <motion.button
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      whileHover={{ scale: canSubmit ? 1.015 : 1 }}
                      whileTap={{ scale: canSubmit ? 0.985 : 1 }}
                      onClick={() => canSubmit && goToStep(3)}
                      disabled={!canSubmit}
                      className={`py-2.5 px-5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all duration-300 ${
                        canSubmit
                          ? 'bg-gradient-to-r from-primary-500 to-blue-600 text-white shadow-[0_4px_16px_rgba(59,130,246,0.3)]'
                          : 'bg-gray-100 dark:bg-white/5 text-content-tertiary cursor-not-allowed'
                      }`}
                    >
                      Continue
                      <ChevronRight className="w-4 h-4" />
                    </motion.button>
                  )}
                </div>
              </motion.div>
            )}

            {/* ============================================================== */}
            {/* Step 3: Optional Enrichment + Submit                           */}
            {/* ============================================================== */}
            {wizardStep === 3 && (
              <motion.div
                key="step-3"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.3, ease: 'easeInOut' }}
              >
                {/* Target role badge */}
                <div className="flex items-center justify-center gap-2 mb-6">
                  <span className="badge-blue text-sm">
                    Targeting: {targetRole}
                  </span>
                  <button
                    onClick={() => goToStep(1)}
                    className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    title="Edit target role"
                  >
                    <Pencil className="w-3.5 h-3.5 text-content-tertiary" />
                  </button>
                </div>

                <div className="text-center mb-6">
                  <h2 className="text-2xl sm:text-3xl font-bold text-content-primary dark:text-content-inverse mb-2">
                    Ready to analyze
                  </h2>
                  <p className="text-sm text-content-secondary dark:text-content-secondary">
                    Add optional context below, or go ahead and launch the analysis
                  </p>
                </div>

                {/* Resume summary */}
                <div className="glass-subtle rounded-2xl p-4 mb-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {resumeMode === 'upload' && <FileCheck className="w-4 h-4 text-emerald-500" />}
                      {resumeMode === 'paste' && <FileText className="w-4 h-4 text-primary-500" />}
                      {resumeMode === 'quick' && <User className="w-4 h-4 text-primary-500" />}
                      <span className="text-sm font-medium text-content-primary dark:text-content-inverse">
                        {resumeMode === 'upload'
                          ? uploadedFileName
                          : resumeMode === 'paste'
                          ? `Resume pasted (${resumeText.split(/\s+/).filter(Boolean).length} words)`
                          : `${currentRole} - ${yearsExperience}yr`
                        }
                      </span>
                    </div>
                    <button
                      onClick={() => goToStep(2)}
                      className="text-xs font-medium text-primary-500 hover:text-primary-600 dark:text-primary-400 dark:hover:text-primary-300 transition-colors"
                    >
                      Edit
                    </button>
                  </div>
                </div>

                {/* Optional enrichment toggle */}
                <AnimatePresence>
                  {!showEnrichment ? (
                    <motion.button
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0, height: 0 }}
                      onClick={() => setShowEnrichment(true)}
                      className="flex items-center gap-2 text-sm font-medium text-primary-500 hover:text-primary-600 dark:text-primary-400 dark:hover:text-primary-300 transition-colors mb-6 mx-auto"
                    >
                      <Plus className="w-4 h-4" />
                      Add more context for better analysis
                    </motion.button>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden space-y-4 mb-6"
                    >
                      <div>
                        <label className="block text-sm font-medium text-content-secondary dark:text-content-secondary mb-1.5">
                          Location <span className="text-content-tertiary text-xs">(optional)</span>
                        </label>
                        <div className="relative">
                          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-tertiary" />
                          <input
                            type="text"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            placeholder="e.g., San Francisco, Remote, New York..."
                            className="input-glass w-full pl-10 rounded-2xl"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-content-secondary dark:text-content-secondary mb-1.5">
                          Job Description <span className="text-content-tertiary text-xs">(optional — paste the JD for precise analysis)</span>
                        </label>
                        <textarea
                          value={targetJd}
                          onChange={(e) => setTargetJd(e.target.value)}
                          placeholder="Paste the job description of the role you're applying to for a more precise gap analysis..."
                          className="input-glass w-full min-h-[100px] resize-y text-sm rounded-2xl"
                          rows={4}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Analyze button */}
                <motion.button
                  whileHover={{ scale: canSubmit && !isSubmitting ? 1.015 : 1 }}
                  whileTap={{ scale: canSubmit && !isSubmitting ? 0.985 : 1 }}
                  onClick={handleSubmit}
                  disabled={!canSubmit || isSubmitting}
                  className={`w-full py-4 px-6 rounded-2xl font-semibold text-base flex items-center justify-center gap-2.5 transition-all duration-300 ${
                    canSubmit && !isSubmitting
                      ? 'bg-gradient-to-r from-primary-500 to-blue-600 text-white shadow-[0_4px_24px_rgba(59,130,246,0.35)] hover:shadow-[0_6px_32px_rgba(59,130,246,0.45)]'
                      : 'bg-gray-100 dark:bg-white/5 text-content-tertiary cursor-not-allowed !shadow-none'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                      >
                        <Sparkles className="w-5 h-5" />
                      </motion.div>
                      Launching Analysis...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      Analyze My Career
                      <ArrowRight className="w-5 h-5" />
                    </>
                  )}
                </motion.button>

                <p className="mt-3 text-center text-xs text-content-tertiary dark:text-content-tertiary">
                  Analysis typically takes 15-30 seconds using real job market data
                </p>

                {/* Back link */}
                <div className="mt-4 text-center">
                  <button
                    onClick={() => goToStep(2)}
                    className="flex items-center gap-1.5 text-sm font-medium text-content-secondary hover:text-content-primary dark:hover:text-gray-200 transition-colors mx-auto"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </motion.div>

      {/* Bottom trust indicators */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="mt-10 flex flex-wrap items-center justify-center gap-6 text-xs text-content-tertiary dark:text-content-tertiary relative z-10"
      >
        <span className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Real-time market data
        </span>
        <span className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-primary-500" />
          3 specialized AI agents
        </span>
        <span className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-accent-400" />
          Personalized strategy
        </span>
      </motion.div>
    </div>
  )
}
