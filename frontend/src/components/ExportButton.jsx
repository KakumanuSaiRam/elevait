import { useState } from 'react'
import { motion } from 'framer-motion'
import { Download, Loader2, Check, AlertCircle } from 'lucide-react'

export default function ExportButton({ results, targetRole }) {
  const [status, setStatus] = useState('idle') // idle | loading | done | error

  const handleExport = async () => {
    if (status === 'loading') return
    setStatus('loading')

    try {
      const response = await fetch('/api/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          strategy: results.strategy,
          gap_analysis: results.gap_analysis,
          profiler_result: results.profiler_result,
        }),
      })

      if (!response.ok) {
        throw new Error('Export failed')
      }

      // Get the PDF blob
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)

      // Create a download link and trigger it
      const a = document.createElement('a')
      a.href = url
      a.download = `career-strategy-${targetRole.replace(/\s+/g, '-').toLowerCase()}.pdf`
      document.body.appendChild(a)
      a.click()

      // Cleanup
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      setStatus('done')
      setTimeout(() => setStatus('idle'), 3000)
    } catch (err) {
      console.error('Export error:', err)
      setStatus('error')
      setTimeout(() => setStatus('idle'), 3000)
    }
  }

  const config = {
    idle: {
      icon: Download,
      label: 'Export PDF',
      classes: 'btn-glass',
    },
    loading: {
      icon: Loader2,
      label: 'Exporting...',
      classes:
        'btn-glass opacity-70 cursor-wait',
    },
    done: {
      icon: Check,
      label: 'Downloaded!',
      classes:
        'bg-green-500/10 border border-green-500/20 text-green-600 dark:bg-green-400/10 dark:border-green-400/20 dark:text-green-400 rounded-2xl',
    },
    error: {
      icon: AlertCircle,
      label: 'Failed',
      classes:
        'bg-red-500/10 border border-red-500/20 text-red-600 dark:bg-red-400/10 dark:border-red-400/20 dark:text-red-400 rounded-2xl',
    },
  }

  const { icon: Icon, label, classes } = config[status]

  return (
    <motion.button
      whileHover={{ scale: status === 'idle' ? 1.03 : 1 }}
      whileTap={{ scale: status === 'idle' ? 0.97 : 1 }}
      onClick={handleExport}
      disabled={status === 'loading'}
      className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all duration-200 ${classes}`}
    >
      <Icon
        className={`w-4 h-4 ${status === 'loading' ? 'animate-spin' : ''}`}
      />
      <span className="hidden sm:inline">{label}</span>
    </motion.button>
  )
}
