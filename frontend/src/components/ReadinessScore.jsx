import { useEffect, useState, useRef } from 'react'
import { motion, useMotionValue, useTransform, animate } from 'framer-motion'

function getScoreConfig(score) {
  if (score < 30) return {
    gradient: ['#EF4444', '#DC2626'],
    glow: 'rgba(239, 68, 68, 0.25)',
    textLight: 'text-red-600',
    textDark: 'dark:text-red-400',
    label: 'Needs Work',
  }
  if (score <= 60) return {
    gradient: ['#F59E0B', '#D97706'],
    glow: 'rgba(245, 158, 11, 0.25)',
    textLight: 'text-amber-600',
    textDark: 'dark:text-amber-400',
    label: 'Getting There',
  }
  return {
    gradient: ['#10B981', '#059669'],
    glow: 'rgba(16, 185, 129, 0.25)',
    textLight: 'text-emerald-600',
    textDark: 'dark:text-emerald-400',
    label: 'Strong Fit',
  }
}

export default function ReadinessScore({ score = 0 }) {
  const size = 120
  const strokeWidth = 8
  const normalizedScore = Math.min(100, Math.max(0, Math.round(score)))
  const config = getScoreConfig(normalizedScore)

  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius

  // Animated number counter via framer-motion
  const motionVal = useMotionValue(0)
  const rounded = useTransform(motionVal, (v) => Math.round(v))
  const [displayNum, setDisplayNum] = useState(0)

  // Animated stroke offset
  const [offset, setOffset] = useState(circumference)

  const gradientId = `readiness-gradient-${normalizedScore}`

  useEffect(() => {
    // Animate the number counting up
    const controls = animate(motionVal, normalizedScore, {
      duration: 1.5,
      ease: 'easeOut',
    })

    const unsubscribe = rounded.on('change', (v) => setDisplayNum(v))

    // Animate the circle fill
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
    <div className="flex flex-col items-center">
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

          {/* Background track circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className="stroke-gray-200 dark:stroke-gray-700/60"
            strokeWidth={strokeWidth}
          />

          {/* Progress arc */}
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
              transition: 'stroke-dashoffset 1.5s cubic-bezier(0.25, 0.1, 0.25, 1)',
              filter: `drop-shadow(0 0 8px ${config.glow})`,
            }}
          />
        </svg>

        {/* Center score number */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.3, type: 'spring', stiffness: 180, damping: 14 }}
          >
            <span className={`text-3xl font-bold ${config.textLight} ${config.textDark}`}>
              {displayNum}
            </span>
            <span className={`text-base font-semibold ${config.textLight} ${config.textDark}`}>
              %
            </span>
          </motion.div>
        </div>
      </div>

      {/* Label beneath */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6, duration: 0.4 }}
        className="mt-2.5 text-center"
      >
        <p className="text-[11px] font-medium text-content-tertiary dark:text-gray-500">
          Readiness
        </p>
        <p className={`text-xs font-semibold mt-0.5 ${config.textLight} ${config.textDark}`}>
          {config.label}
        </p>
      </motion.div>
    </div>
  )
}
