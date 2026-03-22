import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MessageSquare, Send, Bot, User, ChevronDown } from 'lucide-react'

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-4 py-3">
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

function ChatMessage({ message, index }) {
  const isUser = message.role === 'user'

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: index * 0.04, duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
      className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
    >
      {/* Avatar */}
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm ${
          isUser
            ? 'bg-blue-500/15 dark:bg-blue-400/20'
            : 'bg-gray-200/60 dark:bg-white/10'
        }`}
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

export default function ChatInterface({ messages, setMessages, context }) {
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading])

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isOpen])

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

  const suggestions = [
    'What should I learn first?',
    'How do I close my biggest gap?',
    'What projects would help?',
    'Am I on the right track?',
  ]

  return (
    <div className="glass-card rounded-2xl overflow-hidden">
      {/* Collapsible Header */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-5 py-4 flex items-center gap-3.5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
      >
        <div className="w-10 h-10 rounded-full bg-blue-500/12 dark:bg-blue-400/15 flex items-center justify-center">
          <MessageSquare className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        </div>
        <div className="flex-1 text-left">
          <h3 className="text-sm font-semibold text-content-primary dark:text-content-inverse">
            Ask Follow-up Questions
          </h3>
          <p className="text-xs text-content-tertiary dark:text-gray-500">
            Chat with your career AI about the results
          </p>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <span className="badge-blue text-[10px]">
              {messages.length}
            </span>
          )}
          <motion.div
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
          >
            <ChevronDown className="w-4 h-4 text-content-tertiary dark:text-gray-500" />
          </motion.div>
        </div>
      </button>

      {/* Expandable Body */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="overflow-hidden"
          >
            <div className="border-t border-black/[0.06] dark:border-white/[0.08]">
              {/* Messages Area */}
              <div className="h-[350px] overflow-y-auto p-4 space-y-4">
                {messages.length === 0 && !isLoading && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="flex flex-col items-center justify-center h-full text-center"
                  >
                    <div className="w-12 h-12 rounded-full bg-gray-200/50 dark:bg-white/[0.06] flex items-center justify-center mb-3">
                      <Bot className="w-6 h-6 text-content-tertiary dark:text-gray-500 opacity-60" />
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

              {/* Input Area */}
              <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08]">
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
                  >
                    <Send className="w-4 h-4" />
                  </motion.button>
                </div>
                <p className="mt-1.5 text-[10px] text-content-tertiary dark:text-gray-500">
                  Press Enter to send, Shift+Enter for new line
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
