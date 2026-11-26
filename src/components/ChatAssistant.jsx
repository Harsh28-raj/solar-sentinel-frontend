import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion as Motion } from 'framer-motion'
import { Bot, Loader2, MessageCircle, Send, ShieldCheck, X } from 'lucide-react'
import { fetchChatStatus, sendChatMessage } from '../utils/chatApi'
import '../styles/chat.css'

const MAX_CHARS = 500
const HISTORY_FOR_CONTEXT = 6
const FALLBACK_SUGGESTIONS = [
  'Is it safe to fly Delhi to New York over the pole today?',
  'Can I see the aurora from India right now?',
  'Are satellites at risk at the moment?',
]

/** Renders the small Markdown subset the assistant is told to use, without innerHTML. */
function RichText({ text }) {
  const blocks = String(text).split(/\n{2,}/)
  return blocks.map((block, i) => {
    const lines = block.split('\n').filter(Boolean)
    const isList = lines.length > 0 && lines.every((l) => /^\s*[-*•]\s+/.test(l))
    if (isList) {
      return (
        <ul key={i}>
          {lines.map((l, j) => (
            <li key={j}>
              <Inline text={l.replace(/^\s*[-*•]\s+/, '')} />
            </li>
          ))}
        </ul>
      )
    }
    return (
      <p key={i}>
        {lines.map((l, j) => (
          <span key={j}>
            {j > 0 && <br />}
            <Inline text={l.replace(/^\s*[-*•]\s+/, '• ')} />
          </span>
        ))}
      </p>
    )
  })
}

function Inline({ text }) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
  )
}

export default function ChatAssistant() {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState({ enabled: null, suggestions: FALLBACK_SUGGESTIONS })
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const abortRef = useRef(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetchChatStatus(ctrl.signal)
      .then((s) => setStatus({ enabled: s.enabled, suggestions: s.suggestions?.length ? s.suggestions : FALLBACK_SUGGESTIONS }))
      .catch(() => setStatus((s) => ({ ...s, enabled: false })))
    return () => ctrl.abort()
  }, [])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 150)
  }, [open])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => () => abortRef.current?.abort(), [])

  // Other components can open the panel (and ask a question) via openSentinel()
  const pendingQuestion = useRef(null)
  useEffect(() => {
    const onOpen = (e) => {
      setOpen(true)
      if (e.detail?.question) pendingQuestion.current = e.detail.question
    }
    window.addEventListener('ss:open-chat', onOpen)
    return () => window.removeEventListener('ss:open-chat', onOpen)
  }, [])

  const send = useCallback(
    async (text) => {
      const question = text.trim().slice(0, MAX_CHARS)
      if (!question || sending) return
      const history = messages
        .filter((m) => !m.error)
        .slice(-HISTORY_FOR_CONTEXT)
        .map(({ role, content }) => ({ role, content }))
      setMessages((m) => [...m, { role: 'user', content: question }])
      setInput('')
      setSending(true)
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      try {
        const data = await sendChatMessage(question, history, ctrl.signal)
        setMessages((m) => [
          ...m,
          { role: 'assistant', content: data.answer, guarded: data.guarded, dataTime: data.data_time },
        ])
      } catch (err) {
        if (err.name === 'AbortError') return
        setMessages((m) => [...m, { role: 'assistant', content: err.message, error: true }])
      } finally {
        setSending(false)
      }
    },
    [messages, sending],
  )

  useEffect(() => {
    if (open && pendingQuestion.current && status.enabled !== false) {
      const q = pendingQuestion.current
      pendingQuestion.current = null
      send(q)
    }
  }, [open, send, status.enabled])

  const onKeyDown = (e) => {
    // IME-safe Enter: don't send while composing (e.g. Hindi/Japanese input methods)
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send(input)
    }
  }

  const disabled = status.enabled === false

  return (
    <>
      <Motion.button
        type="button"
        className={`chat-launcher${open ? ' is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="ss-chat-panel"
        aria-label={open ? 'Close assistant' : 'Ask Sentinel, the space-weather assistant'}
        whileTap={{ scale: 0.96 }}
      >
        {open ? <X size={18} aria-hidden /> : <MessageCircle size={18} aria-hidden />}
        <span>{open ? 'Close' : 'Ask Sentinel'}</span>
      </Motion.button>

      <AnimatePresence>
        {open && (
          <Motion.section
            id="ss-chat-panel"
            className="chat-panel"
            role="dialog"
            aria-label="Sentinel space-weather assistant"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <header className="chat-header">
              <div className="chat-avatar" aria-hidden>
                <Bot size={18} />
              </div>
              <div className="chat-title">
                <strong>Sentinel</strong>
                <span>
                  <span className={`chat-dot${disabled ? ' off' : ''}`} aria-hidden />
                  {disabled ? 'Offline' : 'Answers from live NOAA · NASA · CelesTrak data'}
                </span>
              </div>
              <button type="button" className="chat-icon-btn" onClick={() => setOpen(false)} aria-label="Close assistant">
                <X size={16} aria-hidden />
              </button>
            </header>

            <div className="chat-messages" ref={listRef} aria-live="polite">
              {messages.length === 0 && (
                <div className="chat-empty">
                  <p>
                    Ask about current space weather and what it means for flights, satellites, power grids or the
                    aurora. Answers use live readings only.
                  </p>
                  <div className="chat-suggestions">
                    {status.suggestions.slice(0, 4).map((q) => (
                      <button key={q} type="button" className="chat-chip" onClick={() => send(q)} disabled={disabled}>
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m, i) => (
                <Motion.div
                  key={i}
                  className={`chat-msg ${m.role}${m.error ? ' error' : ''}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  {m.role === 'assistant' ? <RichText text={m.content} /> : <p>{m.content}</p>}
                  {m.role === 'assistant' && m.dataTime && !m.guarded && (
                    <span className="chat-meta">
                      Live data · {new Date(m.dataTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                  {m.guarded && (
                    <span className="chat-meta">
                      <ShieldCheck size={12} aria-hidden /> Guardrail
                    </span>
                  )}
                </Motion.div>
              ))}

              {sending && (
                <div className="chat-msg assistant typing" aria-label="Sentinel is checking live data">
                  <span />
                  <span />
                  <span />
                </div>
              )}
            </div>

            <form
              className="chat-input"
              onSubmit={(e) => {
                e.preventDefault()
                send(input)
              }}
            >
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                maxLength={MAX_CHARS}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={disabled ? 'Assistant offline' : 'Ask about flights, aurora, satellites…'}
                aria-label="Your question"
                disabled={disabled}
              />
              <button type="submit" className="chat-send" disabled={disabled || sending || !input.trim()} aria-label="Send">
                {sending ? <Loader2 size={16} className="chat-spin" aria-hidden /> : <Send size={16} aria-hidden />}
              </button>
            </form>
            <p className="chat-footnote">
              Current conditions only, not a forecast. Final decisions belong to airlines and grid or satellite operators.
            </p>
          </Motion.section>
        )}
      </AnimatePresence>
    </>
  )
}
