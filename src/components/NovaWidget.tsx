import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowUp, Check, Copy, Minimize2, Sparkles, X } from 'lucide-react'
import type { AuthSession, PayPilotData } from '../types'
import './NovaWidget.css'

type Message = { role: 'user' | 'model'; text: string }
type Page = 'Overview' | 'Leads' | 'Invoices' | 'Reminders' | 'Analytics' | 'Settings'

const welcome: Message = {
  role: 'model',
  text: 'Hey, I’m NOVA ✦ Your tiny co-pilot for the busywork. Need a follow-up, an invoice rundown, or just a little nudge in the right direction?',
}

function localReply(prompt: string, page: Page, data: PayPilotData) {
  const text = prompt.toLowerCase()
  const unpaid = data.invoices.filter((invoice) => invoice.status !== 'Paid')
  const overdue = unpaid.filter((invoice) => invoice.dueDate < new Date().toISOString().slice(0, 10))
  const amount = unpaid.reduce((sum, invoice) => sum + invoice.amount * (1 + invoice.tax / 100), 0)
  if (/\b(draft|write|email|message|nudge|intro)\b/.test(text)) {
    const invoiceMatch = text.match(/(pp-\d{4}-\d{3})/i)
    const invoice = invoiceMatch ? data.invoices.find((item) => item.number.toLowerCase() === invoiceMatch[1].toLowerCase()) : null
    const name = invoice?.client || data.leads[0]?.name || 'there'
    const company = invoice?.company || ''
    return `Subject: A quick note${invoice ? ` about ${invoice.number}` : ''}\n\nHi ${name.split(' ')[0]},\n\nI hope your week’s going well${company ? ` over at ${company}` : ''}. I wanted to check in${invoice ? ` on invoice ${invoice.number} for $${(invoice.amount * (1 + invoice.tax / 100)).toFixed(2)}` : ' and see how things are moving along'}. Whenever you have a moment, let me know if you have any questions.\n\nThanks so much,\n[Your name]\n\n— Draft only. Review and personalize this before you send it. I haven’t contacted anyone.`
  }
  if (/invoice|paid|payment|outstanding|overdue|collect/.test(text)) {
    return `You have ${unpaid.length} unpaid invoice${unpaid.length === 1 ? '' : 's'}, with ${money(amount)} outstanding${overdue.length ? ` and ${overdue.length} overdue` : ''}. ${overdue[0] ? `${overdue[0].company || overdue[0].client}’s ${overdue[0].number} is the first one I’d gently follow up on.` : 'Nothing is overdue right now.'} Want me to draft a polite nudge?`
  }
  if (/lead|client|pipeline|prospect/.test(text)) {
    const active = data.leads.filter((lead) => lead.stage !== 'Client')
    return `You’ve got ${active.length} active lead${active.length === 1 ? '' : 's'} in your pipeline, worth ${money(active.reduce((sum, lead) => sum + lead.value, 0))} in potential work. ${active[0] ? `${active[0].name} at ${active[0].company || 'their business'} is at the ${active[0].stage.toLowerCase()} stage.` : 'Your pipeline is clear for the next great conversation.'} ${page === 'Leads' ? 'You can update a stage right on the lead card.' : 'Open Leads to see everyone at a glance.'}`
  }
  if (/reminder|follow.?up|today|next|what should|what needs|focus|analytics|summary|overview/.test(text)) {
    return `Quick rundown: ${overdue.length} overdue invoice${overdue.length === 1 ? '' : 's'}, ${data.reminders.filter((item) => !item.done).length} open reminder${data.reminders.filter((item) => !item.done).length === 1 ? '' : 's'}, and ${data.leads.filter((lead) => lead.stage !== 'Client').length} active lead${data.leads.filter((lead) => lead.stage !== 'Client').length === 1 ? '' : 's'}. I’d start with the oldest overdue invoice, then give your warmest lead a personal follow-up.`
  }
  return `I can help you find your way around PayPilot, make sense of ${page.toLowerCase()}, or draft a thoughtful client message. Try “What needs a follow-up?” or “Draft a payment reminder.”`
}

function money(value: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)
}

function Creature() {
  return (
    <svg className="nova-creature" viewBox="0 0 92 92" role="img" aria-label="NOVA, your AI companion">
      <defs>
        <radialGradient id="nova-body" cx="42%" cy="32%" r="70%"><stop offset="0" stopColor="#a6a1ff" /><stop offset=".48" stopColor="#655df1" /><stop offset="1" stopColor="#302b82" /></radialGradient>
        <radialGradient id="nova-eye" cx="50%" cy="35%" r="65%"><stop offset="0" stopColor="#fff" /><stop offset=".22" stopColor="#aff5ff" /><stop offset=".63" stopColor="#58c9ff" /><stop offset="1" stopColor="#916bff" /></radialGradient>
        <linearGradient id="nova-horn" x1="0" x2="1" y1="1" y2="0"><stop stopColor="#6d5df6" /><stop offset="1" stopColor="#c7bcff" /></linearGradient>
        <filter id="nova-glow"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <ellipse cx="47" cy="80" rx="23" ry="5" fill="#716aff" opacity=".24" />
      <path d="M26 33 18 17q-2-4 3-2l19 11M65 29l8-15q2-4-3-2L52 25" fill="url(#nova-horn)" stroke="#d3ccff" strokeOpacity=".7" strokeWidth="1.2" />
      <path d="M18 49c0-18 12-31 29-31s29 13 29 31-12 30-29 30S18 67 18 49Z" fill="url(#nova-body)" stroke="#c5c0ff" strokeOpacity=".74" strokeWidth="1.4" />
      <path d="M22 48c-8-6-11 3-6 11 3 4 7 5 10 4M72 48c8-6 11 3 6 11-3 4-7 5-10 4" fill="#655df1" stroke="#bcb4ff" strokeWidth="1.2" />
      <ellipse cx="36" cy="48" rx="7.2" ry="10" fill="url(#nova-eye)" filter="url(#nova-glow)" />
      <ellipse cx="58" cy="48" rx="7.2" ry="10" fill="url(#nova-eye)" filter="url(#nova-glow)" />
      <ellipse cx="38" cy="49" rx="2.2" ry="5.3" fill="#212450" /><ellipse cx="60" cy="49" rx="2.2" ry="5.3" fill="#212450" />
      <circle cx="34" cy="44" r="2.1" fill="#fff" /><circle cx="56" cy="44" r="2.1" fill="#fff" />
      <path d="M43 64q4 4 8 0" fill="none" stroke="#e2dcff" strokeLinecap="round" strokeWidth="1.6" />
      <path d="m29 67-5 6m40-6 5 6" stroke="#a8a1ff" strokeLinecap="round" strokeWidth="2" />
      <path d="M9 31q5-4 7 0m54-13q3-5 7-2m2 49q5 1 5 5" fill="none" stroke="#9eeaff" strokeLinecap="round" strokeWidth="1.6" opacity=".9" />
      <path d="m11 51 1.4 3.5 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6L6 55.9l3.6-1.4zM78 26l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z" fill="#9cecff" filter="url(#nova-glow)" />
      <path d="m46 6 1.2 3.3 3.3 1.2-3.3 1.2-1.2 3.3-1.2-3.3-3.3-1.2 3.3-1.2z" fill="#e0c7ff" />
    </svg>
  )
}

export default function NovaWidget({
  page,
  data,
  session,
  onNavigate,
  onNotify,
  onDraftDone,
}: {
  page: Page
  data: PayPilotData
  session: AuthSession | null
  onNavigate: (page: Page) => void
  onNotify: (message: string) => void
  onDraftDone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([welcome])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const previousPage = useRef(page)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, loading])

  useEffect(() => {
    if (previousPage.current !== page && open) {
      previousPage.current = page
    }
  }, [page, open])

  async function sendMessage(rawText: string) {
    const text = rawText.trim()
    if (!text || loading) return
    const nextMessages = [...messages, { role: 'user' as const, text }]
    setMessages(nextMessages)
    setInput('')
    setLoading(true)
    if (/invoice|payment|paid|overdue/i.test(text)) onNavigate('Invoices')
    else if (/lead|client|prospect|intro/i.test(text)) onNavigate('Leads')
    else if (/reminder|follow.?up/i.test(text)) onNavigate('Reminders')
    try {
      if (!session) {
        await new Promise((resolve) => window.setTimeout(resolve, 550))
        setMessages((current) => [...current, { role: 'model', text: localReply(text, page, data) }])
        if (/draft|write|email|message|nudge|remind|follow.?up|intro/i.test(text)) onDraftDone()
        return
      }
      const context = JSON.stringify({
        page,
        leads: data.leads.map(({ name, company, stage, value }) => ({ name, company, stage, value })),
        invoices: data.invoices.map(({ number, client, company, amount, tax, dueDate, status }) => ({ number, client, company, amount, tax, dueDate, status })),
        reminders: data.reminders.filter((reminder) => !reminder.done).map(({ title, date }) => ({ title, date })),
      })
      const response = await fetch('/api/nova', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          context,
          messages: nextMessages.slice(-12).map(({ role, text: messageText }) => ({ role, text: messageText })),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'NOVA could not reply right now.')
      setMessages((current) => [...current, { role: 'model', text: result.text }])
      if (/draft|write|email|message|nudge|remind|follow.?up|intro/i.test(text)) onDraftDone()
    } catch (sendError) {
      const message = sendError instanceof Error ? sendError.message : 'NOVA could not reply right now.'
      setMessages((current) => [...current, { role: 'model', text: `A tiny hiccup on my end: ${message}` }])
      onNotify(message)
    } finally {
      setLoading(false)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    }
  }

  useEffect(() => {
    const handlePrompt = (event: Event) => {
      const detail = (event as CustomEvent<{ prompt: string }>).detail
      if (!detail?.prompt) return
      setOpen(true)
      void sendMessage(detail.prompt)
    }
    window.addEventListener('paypilot:nova-prompt', handlePrompt)
    return () => window.removeEventListener('paypilot:nova-prompt', handlePrompt)
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendMessage(input)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendMessage(input)
    }
  }

  async function copyDraft(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      onNotify('Could not copy this draft. Select the text to copy it instead.')
    }
  }

  return (
    <>
      {open && <section className="nova-window" role="dialog" aria-label="Chat with NOVA">
        <header className="nova-header">
          <div className="nova-header-creature"><Creature /></div>
          <div className="nova-heading"><strong>NOVA</strong><span><i /> {session ? 'Your Gemini co-pilot' : 'Your friendly co-pilot'}</span></div>
          <button className="nova-window-button" aria-label="Minimize NOVA" onClick={() => setOpen(false)}><Minimize2 size={16} /></button>
          <button className="nova-window-button close" aria-label="Close NOVA" onClick={() => setOpen(false)}><X size={16} /></button>
        </header>
        <div className="nova-message-list" ref={scrollRef}>
          <div className="nova-date-divider"><span>TODAY</span></div>
          {messages.map((message, index) => <article key={`${index}-${message.role}`} className={`nova-message ${message.role === 'user' ? 'from-user' : 'from-nova'}`}>
            {message.role === 'model' && <span className="nova-message-avatar"><Sparkles size={12} /></span>}
            <div className="nova-bubble"><p>{message.text}</p>{message.role === 'model' && /subject:/i.test(message.text) && <button className="copy-draft" onClick={() => void copyDraft(message.text)}>{copied ? <Check size={12} /> : <Copy size={12} />}{copied ? 'Copied' : 'Copy draft'}</button>}</div>
          </article>)}
          {loading && <div className="nova-typing"><span /><span /><span /><small>NOVA is thinking</small></div>}
          {!loading && messages.length === 1 && <div className="nova-suggestions"><button onClick={() => void sendMessage('What needs a follow-up?')}>What needs a follow-up?</button><button onClick={() => void sendMessage('Give me a quick invoice rundown.')}>Invoice rundown</button></div>}
        </div>
        <form className="nova-composer" onSubmit={submit}>
          <input ref={inputRef} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={handleKeyDown} placeholder="Ask NOVA anything…" aria-label="Message NOVA" disabled={loading} />
          {input && <button type="button" className="nova-clear" aria-label="Clear message" onClick={() => setInput('')}><X size={13} /></button>}
          <button className="nova-send" aria-label="Send message" disabled={!input.trim() || loading}><ArrowUp size={16} /></button>
        </form>
        <div className="nova-disclaimer">NOVA can make mistakes. Review drafts before sending.</div>
      </section>}
      <button className={`nova-fab ${open ? 'nova-fab-open' : ''}`} aria-label={open ? 'Close NOVA assistant' : 'Open NOVA assistant'} onClick={() => setOpen(!open)}>
        <span className="nova-fab-aura" /><Creature />
        {!open && <span className="nova-tooltip"><Sparkles size={13} /> Need a hand?</span>}
      </button>
    </>
  )
}
