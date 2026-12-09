import { useState, useRef, useEffect, useCallback } from 'react'
import './Chatbot.css'

// Chat requests are forwarded to the server proxy at /api/chatbot
const API_URL = '/api/chatbot'


const QUICK_REPLIES = [
  { label: 'Vos services', text: 'Quels sont vos services ?' },
  { label: 'Devis', text: 'Je voudrais un devis pour une installation solaire' },
  { label: 'Panneaux', text: 'Comment fonctionnent les panneaux solaires ?' },
  { label: 'Contact', text: 'Comment vous contacter ?' },
]

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false)
  const [showAnnouncement, setShowAnnouncement] = useState(false)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Bonjour et bienvenue chez SupraMax Energy ! ☀️\n\nJe suis **Chamouss**, votre conseiller virtuel, ravi de vous accompagner vers l\'indépendance énergétique.\n\nComment puis-je vous aider aujourd\'hui ?',
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => { scrollToBottom() }, [messages, loading, scrollToBottom])
  useEffect(() => { if (isOpen) inputRef.current?.focus() }, [isOpen])

  useEffect(() => {
    const timer = setTimeout(() => setShowAnnouncement(true), 2000)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (showAnnouncement) {
      const timer = setTimeout(() => setShowAnnouncement(false), 6000)
      return () => clearTimeout(timer)
    }
  }, [showAnnouncement])

  const sendMessage = async (text) => {
    const msg = (text || input).trim()
    if (!msg || loading) return

    // Client-side should not contain the API key. The server proxy will attach it.

    const userMsg = { role: 'user', content: msg }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setLoading(true)
    setShowAnnouncement(false)

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          // Le prompt système, le modèle et les limites sont imposés côté serveur.
          messages: [...messages.slice(-10), userMsg],
        }),
      })

      const data = await res.json()
      const reply = data.choices?.[0]?.message?.content || 'Désolé, je n\'ai pas pu traiter votre demande. Réessayez plus tard.'
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }])
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Erreur de connexion. Vérifiez votre connexion internet et réessayez.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  // Échappe le HTML AVANT d'appliquer le mini-markdown : empêche toute
  // injection de balises (XSS) via la réponse du modèle ou le message saisi.
  const escapeHtml = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

  const renderMessage = (content) => {
    return escapeHtml(content)
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .split('\n')
      .map((line, i) => {
        if (line.startsWith('- ')) return `<li>${line.slice(2)}</li>`
        if (line.match(/^\d+\.\s/)) return `<li>${line.replace(/^\d+\.\s/, '')}</li>`
        return line
      })
      .join('\n')
  }

  return (
    <>
      {/* ── Welcome Announcement ──────────────── */}
      {showAnnouncement && !isOpen && (
        <div className="chatbot-announce" onClick={() => { setIsOpen(true); setShowAnnouncement(false) }}>
          <div className="chatbot-announce__avatar">
            <span className="material-symbols-outlined">solar_power</span>
          </div>
          <div className="chatbot-announce__content">
            <strong>Chamouss</strong>
            <span>Besoin d'aide ? Je suis là pour vous guider ! ☀️</span>
          </div>
          <button className="chatbot-announce__close" onClick={(e) => { e.stopPropagation(); setShowAnnouncement(false) }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
      )}

      {/* ── Floating Button ──────────────────── */}
      <button
        className={`chatbot-fab ${isOpen ? 'chatbot-fab--open' : ''} ${showAnnouncement ? 'chatbot-fab--pulse' : ''}`}
        onClick={() => { setIsOpen(!isOpen); setShowAnnouncement(false) }}
        aria-label="Chat avec Chamouss"
      >
        <div className="chatbot-fab__inner">
          {isOpen ? (
            <span className="material-symbols-outlined">close</span>
          ) : (
            <span className="material-symbols-outlined">chat</span>
          )}
        </div>
      </button>

      {/* ── Chat Window ─────────────────────── */}
      {isOpen && (
        <div className="chatbot">
          {/* Header */}
          <div className="chatbot__header">
            <div className="chatbot__header-bg" />
            <div className="chatbot__avatar">
              <span className="material-symbols-outlined">solar_power</span>
              <span className="chatbot__avatar-ring" />
            </div>
            <div className="chatbot__header-info">
              <h4>Chamouss</h4>
              <span className="chatbot__status">
                <span className="chatbot__status-dot" />
                Assistant IA — SupraMax Energy
              </span>
            </div>
            <button className="chatbot__close" onClick={() => setIsOpen(false)}>
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          {/* Messages */}
          <div className="chatbot__messages">
            {messages.map((msg, i) => (
              <div key={i} className={`chatbot__msg chatbot__msg--${msg.role}`}>
                {msg.role === 'assistant' && (
                  <div className="chatbot__msg-avatar">
                    <span className="material-symbols-outlined">solar_power</span>
                  </div>
                )}
                <div className="chatbot__bubble">
                  <div dangerouslySetInnerHTML={{ __html: renderMessage(msg.content) }} />
                </div>
              </div>
            ))}
            {loading && (
              <div className="chatbot__msg chatbot__msg--assistant">
                <div className="chatbot__msg-avatar">
                  <span className="material-symbols-outlined">solar_power</span>
                </div>
                <div className="chatbot__bubble chatbot__bubble--typing">
                  <span className="chatbot__dot" />
                  <span className="chatbot__dot" />
                  <span className="chatbot__dot" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Replies */}
          {messages.length <= 1 && (
            <div className="chatbot__quick">
              {QUICK_REPLIES.map((qr, i) => (
                <button key={i} className="chatbot__quick-btn" onClick={() => sendMessage(qr.text)}>
                  {qr.label}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <div className="chatbot__input-wrap">
            <input
              ref={inputRef}
              type="text"
              className="chatbot__input"
              placeholder="Posez votre question..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
            />
            <button
              className="chatbot__send"
              onClick={() => sendMessage()}
              disabled={!input.trim() || loading}
              aria-label="Envoyer"
            >
              <span className="material-symbols-outlined">send</span>
            </button>
          </div>
        </div>
      )}
    </>
  )
}
