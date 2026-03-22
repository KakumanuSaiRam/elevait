import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MessageSquare, Send, Bot, User, X } from 'lucide-react'

/* ── Contextual Suggestions ──────────────────────────────────────── */

function getContextualSuggestions(results) {
  const suggestions = []
  const gaps = results?.gap_analysis?.gaps || []
  const strategy = results?.strategy || {}

  if (gaps.length > 0) {
    suggestions.push(`How do I learn ${gaps[0].skill} quickly?`)
    if (gaps.length > 1)
      suggestions.push(
        `What's more important: ${gaps[0].skill} or ${gaps[1].skill}?`
      )
  }
  if (strategy.phases?.length > 0) {
    suggestions.push('Can I compress Phase 1 to 2 weeks?')
  }
  suggestions.push('What should I focus on this week?')
  if (strategy.ready_by_date) {
    suggestions.push(`Can I be ready faster than ${strategy.ready_by_date}?`)
  }

  return suggestions.slice(0, 4)
}

/* ── Typing Indicator ────────────────────────────────────────────── */

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-4 py-3" role="status" aria-label="Assistant is typing">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-blue-400 dark:bg-blue-300"
          animate={{ y: [0, -4, 0] }}
          transition={{
            duration: 0.5,
            repeat: Infinity,
            delay: i * 0.15,
            ease: 'easeInOut',
          }}
        />
      ))}
    </div>
  )
}

/* ── Chat Message ────────────────────────────────────────────────── */

function ChatMessage({ message, index }) {
  const isUser = message.role === 'user'

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        delay: index * 0.04,
        duration: 0.3,
        ease: [0.25, 0.46, 0.45, 0.94],
      }}
      className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
      role="listitem"
    >
      {/* Avatar */}
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm ${
          isUser
            ? 'bg-blue-500/15 dark:bg-blue-400/20'
            : 'bg-gray-200/60 dark:bg-white/10'
        }`}
        aria-hidden="true"
      >
        {isUser ? (
          <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-300" />
        ) : (
          <Bot className="w-3.5 h-3.5 text-content-secondary dark:text-gray-300" />
        )}
      </div>

      {/* Bubble */}
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${
          isUser
            ? 'bg-blue-500/10 border border-blue-500/15 dark:bg-blue-400/15 dark:border-blue-400/20'
            : 'glass-subtle'
        }`}
      >
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-content-primary dark:text-content-inverse">
          {message.content}
        </p>
      </div>
    </motion.div>
  )
}

/* ── Main FloatingChat Component ─────────────────────────────────── */

export default function FloatingChat({
  messages,
  setMessages,
  context,
  prefillMessage,
  onClearPrefill,
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [hasAnimated, setHasAnimated] = useState(false)
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  const suggestions = getContextualSuggestions(context?.results)

  /* ── Scroll to bottom ──────────────────────────────────────────── */
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading, scrollToBottom])

  /* ── Focus input when panel opens ──────────────────────────────── */
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isOpen])

  /* ── Mark entrance animation done ──────────────────────────────── */
  useEffect(() => {
    const timer = setTimeout(() => setHasAnimated(true), 1200)
    return () => clearTimeout(timer)
  }, [])

  /* ── Handle prefill message from other components ──────────────── */
  useEffect(() => {
    if (prefillMessage) {
      setIsOpen(true)
      setInput(prefillMessage)
      if (onClearPrefill) onClearPrefill()
    }
  }, [prefillMessage, onClearPrefill])

  /* ── Send message ──────────────────────────────────────────────── */
  const handleSend = async () => {
    const trimmed = input.trim()
    if (!trimmed || isLoading) return

    const userMessage = { role: 'user', content: trimmed }
    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          context: {
            profiler_result: context?.results?.profiler_result,
            gap_analysis: context?.results?.gap_analysis,
            strategy: context?.results?.strategy,
            conversation_history: [...messages, userMessage].map((m) => ({
              role: m.role,
              content: m.content,
            })),
          },
        }),
      })

      if (!response.ok) {
        throw new Error('Chat request failed')
      }

      const data = await response.json()
      const assistantMessage = {
        role: 'assistant',
        content:
          data.response ||
          data.message ||
          data.reply ||
          'I apologize, I could not generate a response.',
      }

      setMessages((prev) => [...prev, assistantMessage])
    } catch (err) {
      console.error('Chat error:', err)
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Sorry, I encountered an error. Please try again.',
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  /* ── Escape to close ───────────────────────────────────────────── */
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' && isOpen) setIsOpen(false)
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [isOpen])

  const messageCount = messages.length

  return (
    <>
      <AnimatePresence mode="wait">
        {isOpen ? (
          /* ── Chat Panel ──────────────────────────────────────── */
          <motion.div
            key="panel"
            initial={{ opacity: 0, scale: 0.5, y: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.5, y: 40 }}
            transition={{ duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="fixed inset-x-4 bottom-4 top-20 sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[400px] sm:h-[520px] z-50 glass-elevated rounded-2xl shadow-xl flex flex-col overflow-hidden"
            style={{ transformOrigin: 'bottom right' }}
            role="dialog"
            aria-label="Career AI Assistant chat"
            aria-modal="true"
          >
            {/* ── Header ──────────────────────────────────────── */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-r from-primary-500 to-primary-700 flex items-center justify-center">
                  <Bot className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-content-primary dark:text-content-inverse">
                    Career AI Assistant
                  </h3>
                  <p className="text-[10px] text-content-tertiary dark:text-gray-500">
                    Ask anything about your analysis
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full glass-subtle flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                aria-label="Close chat"
              >
                <X className="w-4 h-4 text-content-secondary dark:text-gray-400" />
              </button>
            </div>

            {/* ── Messages Area ────────────────────────────────── */}
            <div
              className="flex-1 overflow-y-auto p-4 space-y-4"
              role="list"
              aria-label="Chat messages"
            >
              {messages.length === 0 && !isLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="flex flex-col items-center justify-center h-full text-center"
                >
                  <div className="w-12 h-12 rounded-full bg-gray-200/50 dark:bg-white/[0.06] flex items-center justify-center mb-3">
                    <Bot
                      className="w-6 h-6 text-content-tertiary dark:text-gray-500 opacity-60"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-sm text-content-secondary dark:text-gray-300">
                    Ask me anything about your career analysis
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 mt-4 max-w-sm">
                    {suggestions.map((s) => (
                      <motion.button
                        key={s}
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          setInput(s)
                          inputRef.current?.focus()
                        }}
                        className="text-xs px-3 py-1.5 rounded-full glass-subtle text-content-secondary dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        {s}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}

              {messages.map((msg, i) => (
                <ChatMessage key={i} message={msg} index={i} />
              ))}

              {isLoading && (
                <div className="flex gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-gray-200/60 dark:bg-white/10 flex items-center justify-center flex-shrink-0">
                    <Bot className="w-3.5 h-3.5 text-content-secondary dark:text-gray-300" />
                  </div>
                  <div className="glass-subtle rounded-2xl">
                    <TypingIndicator />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* ── Input Area ───────────────────────────────────── */}
            <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08] flex-shrink-0">
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type your question..."
                  className="input-glass flex-1 resize-none text-sm min-h-[42px] max-h-[120px] py-2.5 px-3.5 rounded-2xl"
                  rows={1}
                  disabled={isLoading}
                  aria-label="Chat message input"
                />
                <motion.button
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={handleSend}
                  disabled={!input.trim() || isLoading}
                  className={`btn-primary p-2.5 rounded-xl transition-all duration-200 ${
                    !input.trim() || isLoading
                      ? 'opacity-40 cursor-not-allowed'
                      : ''
                  }`}
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </motion.button>
              </div>
              <p className="mt-1.5 text-[10px] text-content-tertiary dark:text-gray-500">
                Press Enter to send, Shift+Enter for new line
              </p>
            </div>
          </motion.div>
        ) : (
          /* ── FAB Button ──────────────────────────────────────── */
          <motion.button
            key="fab"
            initial={{ scale: 0, opacity: 0 }}
            animate={{
              scale: 1,
              opacity: 1,
              ...(hasAnimated
                ? {}
                : { y: [10, -4, 0] }),
            }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{
              duration: 0.4,
              ease: [0.25, 0.46, 0.45, 0.94],
              ...(hasAnimated
                ? {}
                : { y: { duration: 0.6, delay: 0.4, ease: 'easeOut' } }),
            }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => setIsOpen(true)}
            className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-gradient-to-r from-primary-500 to-primary-700 shadow-lg shadow-primary-500/25 text-white flex items-center justify-center"
            aria-label={`Open chat${messageCount > 0 ? `, ${messageCount} messages` : ''}`}
          >
            <MessageSquare className="w-6 h-6" />

            {/* Message count badge */}
            {messageCount > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm"
              >
                {messageCount > 9 ? '9+' : messageCount}
              </motion.span>
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </>
  )
}
