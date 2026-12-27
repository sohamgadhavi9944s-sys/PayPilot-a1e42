import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import {
  Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, Bell, BriefcaseBusiness,
  CalendarClock, Check, CheckCircle2, ChevronDown, CircleHelp,
  Clock3, Download, FileCheck2, FilePlus2, FileText, Heart, LayoutDashboard, LogOut,
  Mail, Menu, Plus, Search, Settings, Sparkles, Trash2, Users,
  WalletCards, X,
} from 'lucide-react'
import NovaWidget from './components/NovaWidget'
import {
  emptyData, isCloudConfigured, loadCloudData, newId, readLocalData, readSession,
  refreshSession, saveCloudData, signIn, signUp, supabaseUrl, writeLocalData, writeSession,
} from './lib/data'
import type { AuthSession, Invoice, InvoiceStatus, Lead, LeadStage, PayPilotData, Reminder } from './types'
import './App.css'

type Page = 'Overview' | 'Leads' | 'Invoices' | 'Reminders' | 'Analytics' | 'Settings'
type Modal = 'lead' | 'invoice' | 'reminder' | null

const pages: { name: Page; icon: typeof LayoutDashboard }[] = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Leads', icon: Users },
  { name: 'Invoices', icon: FileText },
  { name: 'Reminders', icon: CalendarClock },
  { name: 'Analytics', icon: Activity },
]

const today = () => new Date().toISOString().slice(0, 10)
const pageDateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()
const reportMonths = (() => {
  const current = new Date()
  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(current.getFullYear(), current.getMonth() - 11 + index, 1)
    return { year: month.getFullYear(), monthIndex: month.getMonth(), label: month.toLocaleDateString('en-US', { month: 'short' }) }
  })
})()
const currentReportYear = reportMonths[reportMonths.length - 1].year
const money = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(amount)
const prettyDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const totalFor = (invoice: Invoice) => invoice.amount + invoice.amount * (invoice.tax / 100)
const overdue = (invoice: Invoice) => invoice.status !== 'Paid' && invoice.dueDate < today()

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)
}

function downloadInvoice(invoice: Invoice) {
  const printWindow = window.open('', '_blank', 'width=820,height=900')
  if (!printWindow) return
  printWindow.opener = null
  printWindow.document.write(`<!doctype html><html><head><title>${escapeHtml(invoice.number)}</title><style>
    *{box-sizing:border-box}body{margin:0;padding:64px;font:15px/1.55 Arial,sans-serif;color:#1c2b22}
    header{display:flex;justify-content:space-between;border-bottom:1px solid #dce2d8;padding-bottom:28px}
    h1{font-size:34px;letter-spacing:-1px;margin:0}h2{font-size:13px;text-transform:uppercase;letter-spacing:1.4px;color:#78847b}
    .brand{font-size:19px;font-weight:700;color:#173e32}.meta{text-align:right;color:#68746b}
    .parties{display:flex;justify-content:space-between;margin:44px 0}.label{color:#78847b;font-size:12px;text-transform:uppercase;letter-spacing:1px}
    .description{padding:22px 0;border-top:1px solid #dce2d8;border-bottom:1px solid #dce2d8}
    .total{text-align:right;font-size:20px;font-weight:700;margin-top:26px}.note{margin-top:72px;color:#78847b;font-size:12px}
    @media print{body{padding:36px}}
  </style></head><body><header><div><div class="brand">PayPilot</div><h1>Invoice</h1></div><div class="meta"><strong>${escapeHtml(invoice.number)}</strong><br>Due ${escapeHtml(prettyDate(invoice.dueDate))}</div></header>
  <div class="parties"><div><div class="label">Billed to</div><strong>${escapeHtml(invoice.client)}</strong><br>${escapeHtml(invoice.company)}<br>${escapeHtml(invoice.email)}</div><div><div class="label">Invoice date</div>${escapeHtml(prettyDate(invoice.createdAt))}</div></div>
  <div class="description"><strong>${escapeHtml(invoice.description || 'Professional services')}</strong><div>${money(invoice.amount)} · Tax ${invoice.tax}% (${money(invoice.amount * invoice.tax / 100)})</div></div>
  <div class="total">Total due&nbsp;&nbsp; ${money(totalFor(invoice))}</div><div class="note">Thank you for your business.</div>
  <script>window.onload=()=>window.print()</script></body></html>`)
  printWindow.document.close()
}

function App() {
  const [page, setPage] = useState<Page>('Overview')
  const [session, setSession] = useState<AuthSession | null>(() => isCloudConfigured ? readSession() : null)
  const [demoMode, setDemoMode] = useState(!isCloudConfigured)
  const [data, setData] = useState<PayPilotData>(() => readLocalData())
  const [ready, setReady] = useState(!isCloudConfigured)
  const [toast, setToast] = useState('')
  const [search, setSearch] = useState('')
  const [leadStageFilter, setLeadStageFilter] = useState<LeadStage | null>(null)
  const [modal, setModal] = useState<Modal>(null)
  const [drafting, setDrafting] = useState<Lead | Invoice | null>(null)
  const [authView, setAuthView] = useState<'signin' | 'signup'>('signin')
  const [saving, setSaving] = useState(false)
  const [confetti, setConfetti] = useState(false)
  const [geminiReady, setGeminiReady] = useState(false)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('Last 6 months')
  const [showPeriod, setShowPeriod] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [leadForm, setLeadForm] = useState({ name: '', company: '', email: '', value: '', stage: 'New' as LeadStage })
  const [invoiceForm, setInvoiceForm] = useState({ client: '', company: '', email: '', description: '', amount: '', tax: '8', dueDate: '' })
  const [reminderForm, setReminderForm] = useState({ title: '', date: '' })
  const [authForm, setAuthForm] = useState({ email: '', password: '' })
  const [likes, setLikes] = useState<string[]>([])

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast((current) => current === message ? '' : current), 2800)
  }

  const celebrate = () => {
    setConfetti(true)
    window.setTimeout(() => setConfetti(false), 900)
  }

  useEffect(() => {
    if (!isCloudConfigured || demoMode || !session) return
    let active = true
    refreshSession(session)
      .then((validSession) => loadCloudData(validSession).then((remoteData) => ({ validSession, remoteData })))
      .then(({ validSession, remoteData }) => {
        if (!active) return
        if (validSession.access_token !== session.access_token) setSession(validSession)
        setData(remoteData)
        setReady(true)
      })
      .catch(() => {
        if (!active) return
        setError('Could not load your cloud workspace. Check your Supabase setup.')
        notify('Could not load your cloud workspace. Check your Supabase setup.')
        setReady(true)
      })
    return () => { active = false }
  }, [session, demoMode])

  useEffect(() => {
    if (!ready) return
    if (demoMode || !session) {
      writeLocalData(data)
      return
    }
    const timeout = window.setTimeout(() => {
      saveCloudData(session, data).catch(() => notify('Cloud save failed. Check your connection and try again.'))
    }, 450)
    return () => window.clearTimeout(timeout)
  }, [data, demoMode, ready, session])

  useEffect(() => {
    let active = true
    fetch('/api/health')
      .then((response) => response.json())
      .then((result) => { if (active) setGeminiReady(Boolean(result.geminiConfigured)) })
      .catch(() => { if (active) setGeminiReady(false) })
    return () => { active = false }
  }, [])

  const invoiceStats = useMemo(() => {
    const outstanding = data.invoices.filter((item) => item.status !== 'Paid')
    const received = data.invoices.filter((item) => item.status === 'Paid').reduce((sum, item) => sum + totalFor(item), 0)
    return {
      outstanding: outstanding.reduce((sum, item) => sum + totalFor(item), 0),
      overdue: outstanding.filter(overdue).reduce((sum, item) => sum + totalFor(item), 0),
      received,
      countOverdue: outstanding.filter(overdue).length,
    }
  }, [data.invoices])
  const collectedByMonth = useMemo(() => {
    const months = period === 'This year'
      ? reportMonths.filter((month) => month.year === currentReportYear)
      : reportMonths.slice(period === 'Last 12 months' ? 0 : 6)
    return months.map((month) => {
      const total = data.invoices
        .filter((invoice) => invoice.status === 'Paid' && invoice.paidAt)
        .filter((invoice) => {
          const [year, monthIndex] = invoice.paidAt!.split('-').map(Number)
          return year === month.year && monthIndex - 1 === month.monthIndex
        })
        .reduce((sum, invoice) => sum + totalFor(invoice), 0)
      return { ...month, total }
    })
  }, [data.invoices, period])
  const highestMonth = Math.max(1, ...collectedByMonth.map((month) => month.total))

  const filteredLeads = data.leads.filter((lead) =>
    `${lead.name} ${lead.company} ${lead.email}`.toLowerCase().includes(search.toLowerCase())
    && (!leadStageFilter || lead.stage === leadStageFilter),
  )
  const filteredInvoices = data.invoices.filter((invoice) =>
    `${invoice.number} ${invoice.client} ${invoice.company} ${invoice.email}`.toLowerCase().includes(search.toLowerCase()),
  )

  const setField = <T extends Record<string, string>>(setter: (value: T | ((current: T) => T)) => void, key: keyof T, value: string) => {
    setter((current) => ({ ...current, [key]: value }))
  }

  function addLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!leadForm.name.trim() || !leadForm.email.trim()) {
      setError('Add a contact name and email to save this lead.')
      return
    }
    const lead: Lead = { ...leadForm, id: newId(), name: leadForm.name.trim(), company: leadForm.company.trim(), email: leadForm.email.trim(), value: Number(leadForm.value) || 0, createdAt: today() }
    setData((current) => ({ ...current, leads: [lead, ...current.leads] }))
    setModal(null)
    setLeadForm({ name: '', company: '', email: '', value: '', stage: 'New' })
    setError('')
    celebrate()
    notify('Lead added to your pipeline')
  }

  function addInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!invoiceForm.client.trim() || !invoiceForm.email.trim() || !(Number(invoiceForm.amount) > 0) || !invoiceForm.dueDate) {
      setError('Add a client, email, positive amount, and due date.')
      return
    }
    const year = new Date().getFullYear()
    const count = data.invoices.length + 1
    const invoice: Invoice = {
      ...invoiceForm,
      id: newId(),
      number: `PP-${year}-${String(count).padStart(3, '0')}`,
      client: invoiceForm.client.trim(),
      company: invoiceForm.company.trim(),
      email: invoiceForm.email.trim(),
      amount: Number(invoiceForm.amount),
      tax: Number(invoiceForm.tax) || 0,
      status: 'Sent',
      createdAt: today(),
    }
    const reminder: Reminder = {
      id: newId(),
      title: `Follow up on ${invoice.number}`,
      date: invoice.dueDate,
      done: false,
      invoiceId: invoice.id,
    }
    setData((current) => ({ ...current, invoices: [invoice, ...current.invoices], reminders: [reminder, ...current.reminders] }))
    setModal(null)
    setInvoiceForm({ client: '', company: '', email: '', description: '', amount: '', tax: '8', dueDate: '' })
    setError('')
    celebrate()
    notify(`${invoice.number} created — ready to download or send`)
  }

  function addReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reminderForm.title.trim() || !reminderForm.date) {
      setError('Add a reminder description and date.')
      return
    }
    setData((current) => ({
      ...current,
      reminders: [{ id: newId(), title: reminderForm.title.trim(), date: reminderForm.date, done: false }, ...current.reminders],
    }))
    setModal(null)
    setReminderForm({ title: '', date: '' })
    setError('')
    celebrate()
    notify('Reminder added')
  }

  function markPaid(invoice: Invoice) {
    setData((current) => ({
    ...current,
    invoices: current.invoices.map((item) => item.id === invoice.id ? { ...item, status: 'Paid' as InvoiceStatus, paidAt: today() } : item),
      reminders: current.reminders.map((item) => item.invoiceId === invoice.id ? { ...item, done: true } : item),
    }))
    celebrate()
    notify(`${invoice.number} marked as paid`)
  }

  function toggleReminder(reminder: Reminder) {
    setData((current) => ({ ...current, reminders: current.reminders.map((item) => item.id === reminder.id ? { ...item, done: !item.done } : item) }))
  }

  function removeLead(lead: Lead) {
    if (!window.confirm(`Remove ${lead.name} from your leads?`)) return
    setData((current) => ({ ...current, leads: current.leads.filter((item) => item.id !== lead.id) }))
    notify('Lead removed')
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (authView === 'signup') {
        const result = await signUp(authForm.email, authForm.password)
        if (!result) {
          setError('Check your email to confirm your new account, then sign in.')
          setAuthView('signin')
        } else {
          setDemoMode(false)
          setReady(false)
          setSession(result)
          setData(emptyData)
          notify('Your PayPilot workspace is ready')
        }
      } else {
        const result = await signIn(authForm.email, authForm.password)
        setDemoMode(false)
        setReady(false)
        setSession(result)
        notify('Welcome back')
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Could not complete sign in.')
    } finally {
      setSaving(false)
    }
  }

  function signOut() {
    writeSession(null)
    setSession(null)
    setDemoMode(!isCloudConfigured)
    setReady(!isCloudConfigured)
    setData(readLocalData())
    notify('Signed out')
  }

  function askNova(prompt: string, context = '') {
    window.dispatchEvent(new CustomEvent('paypilot:nova-prompt', { detail: { prompt, context } }))
  }

  const pageTitle: Record<Page, string> = {
    Overview: 'Your business, in flow.',
    Leads: 'A good relationship starts here.',
    Invoices: 'Get paid for your good work.',
    Reminders: 'Nothing slips through the cracks.',
    Analytics: 'A clearer view of what’s working.',
    Settings: 'Make PayPilot yours.',
  }

  if (isCloudConfigured && !demoMode && !session) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="brand auth-brand"><span className="brand-mark"><span /></span><span>PayPilot</span></div>
          <p className="eyebrow">YOUR BUSINESS, IN FLOW</p>
          <h1>{authView === 'signin' ? 'Welcome back.' : 'Make room to grow.'}</h1>
          <p className="auth-copy">One calm place for clients, invoices, and the work between them.</p>
          <form className="form-stack" onSubmit={submitAuth}>
            <label>Email address<input type="email" autoComplete="email" required value={authForm.email} onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })} placeholder="you@studio.com" /></label>
            <label>Password<input type="password" minLength={8} autoComplete={authView === 'signin' ? 'current-password' : 'new-password'} required value={authForm.password} onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })} placeholder="At least 8 characters" /></label>
            {error && <p className="form-error">{error}</p>}
            <button className="primary-button auth-submit" disabled={saving}>{saving ? 'One moment…' : authView === 'signin' ? 'Sign in' : 'Create account'} <ArrowRight size={16} /></button>
          </form>
          <button className="auth-switch" onClick={() => { setError(''); setAuthView(authView === 'signin' ? 'signup' : 'signin') }}>
            {authView === 'signin' ? 'New to PayPilot? Create an account' : 'Already have an account? Sign in'}
          </button>
          <button className="auth-demo" onClick={() => { setData(readLocalData()); setDemoMode(true); setReady(true); setError('') }}>Take a look around first <ArrowRight size={13} /></button>
          <p className="auth-security"><CheckCircle2 size={14} /> Your workspace is private to your account.</p>
        </div>
      </div>
    )
  }

  if (!ready) {
    return <div className="loading-screen"><div className="loading-skeleton"><span className="skeleton-block skeleton-title" /><div><span className="skeleton-block" /><span className="skeleton-block" /><span className="skeleton-block" /></div><span className="skeleton-block skeleton-wide" /></div><span className="loading-shimmer">Opening your workspace…</span></div>
  }

  const unpaidInvoices = data.invoices.filter((invoice) => invoice.status !== 'Paid')
  const dueInvoices = unpaidInvoices.slice().sort((left, right) => left.dueDate.localeCompare(right.dueDate)).slice(0, 2)
  const activeReminders = data.reminders.filter((item) => !item.done)
  const activeLeads = data.leads.filter((lead) => lead.stage !== 'Client')
  const pipelineValue = activeLeads.reduce((sum, lead) => sum + lead.value, 0)

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="mobile-nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={mobileNavOpen ? 'sidebar mobile-sidebar-open' : 'sidebar'}>
        <button className="brand" onClick={() => { setPage('Overview'); setMobileNavOpen(false) }} aria-label="PayPilot home">
          <span className="brand-mark"><span /></span><span>PayPilot</span>
        </button>
        <p className="sidebar-caption">WORKSPACE</p>
        <nav className="main-nav" aria-label="Main navigation">
          {pages.map(({ name, icon: Icon }) => (
            <button key={name} className={page === name ? 'nav-item active' : 'nav-item'} onClick={() => { setPage(name); setMobileNavOpen(false) }}>
              <Icon size={17} strokeWidth={1.8} /><span>{name}</span>
              {name === 'Reminders' && activeReminders.length > 0 && <small className="nav-count">{activeReminders.length}</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-nova">
          <span className="nova-mini-orb"><Sparkles size={15} /></span>
          <div><strong>NOVA is here</strong><small>Your little business co-pilot</small></div>
          <ArrowUpRight size={14} />
        </div>
        <div className="sidebar-bottom">
          <button className={page === 'Settings' ? 'nav-item active' : 'nav-item'} onClick={() => { setPage('Settings'); setMobileNavOpen(false) }}><Settings size={17} /><span>Settings</span></button>
          <button className="nav-item" onClick={() => notify('Help center is coming soon')}><CircleHelp size={17} /><span>Help center</span></button>
          <div className="user-card">
            <div className="avatar">{session?.user.email.slice(0, 2).toUpperCase() || 'JD'}</div>
            <div className="user-meta"><strong>{session?.user.email || 'Jordan Davis'}</strong><span>{demoMode ? 'Demo workspace' : 'Cloud workspace'}</span></div>
            <button className="signout-button" onClick={signOut} aria-label="Sign out"><LogOut size={15} /></button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Open navigation menu" onClick={() => setMobileNavOpen(true)}><Menu size={19} /></button>
          <label className="search-box"><Search size={16} /><input aria-label="Search leads and invoices" placeholder="Find a client or invoice…" value={search} onChange={(event) => setSearch(event.target.value)} />{search && <button className="clear-search" aria-label="Clear search" onClick={() => setSearch('')}><X size={13} /></button>}<kbd>⌘ K</kbd></label>
          <div className="top-actions">
            <span className="save-state"><span /> {demoMode ? 'Saved on this device' : 'Cloud synced'}</span>
            <button className="icon-button" aria-label="Notifications" onClick={() => { setPage('Reminders'); notify(`${activeReminders.length} reminders need your attention`) }}><Bell size={18} />{invoiceStats.countOverdue > 0 && <span className="notification-dot" />}</button>
            <button className="primary-button" onClick={() => { setError(''); setModal(page === 'Invoices' ? 'invoice' : page === 'Reminders' ? 'reminder' : 'lead') }}><Plus size={16} /><span>{page === 'Invoices' ? 'New invoice' : page === 'Reminders' ? 'New reminder' : 'Add a lead'}</span></button>
          </div>
        </header>

        <div className="page">
          <div className="page-heading">
            <div>
              <p className="eyebrow">{pageDateLabel}</p>
              <h1 key={page} className="page-title">{pageTitle[page]}</h1>
              <p className="page-subtitle">{page === 'Overview' ? 'A little less chasing. A little more doing what you do best.' : `${page} · Keep the important things moving forward.`}</p>
            </div>
            {page === 'Overview' && (
              <div className="period-control">
                <button className="period-button" onClick={() => setShowPeriod(!showPeriod)}>{period}<ChevronDown size={15} className={showPeriod ? 'chevron-open' : ''} /></button>
                {showPeriod && <div className="period-menu">{['Last 6 months', 'Last 12 months', 'This year'].map((item) => <button key={item} onClick={() => { setPeriod(item); setShowPeriod(false) }}>{item}{period === item && <Check size={14} />}</button>)}</div>}
              </div>
            )}
          </div>

          {page === 'Overview' && (
            <>
              <section className="stats-grid" aria-label="Business summary">
                <article className="stat-card balance-card tilt-card">
                  <div className="stat-label"><span>Outstanding</span><span className="stat-icon"><WalletCards size={16} /></span></div>
                  <strong key={invoiceStats.outstanding} className="stat-number">{money(invoiceStats.outstanding)}</strong>
                  <div className="stat-foot"><span className="pill pale">{unpaidInvoices.length} invoices</span><span>waiting to be paid</span></div>
                  <div className="balance-decoration" />
                </article>
                <article className="stat-card tilt-card">
                  <div className="stat-label"><span>Collected</span><span className="stat-icon green"><ArrowDownLeft size={15} /></span></div>
                  <strong key={invoiceStats.received} className="stat-number">{money(invoiceStats.received)}</strong>
                  <div className="stat-foot"><span className="positive"><ArrowUpRight size={13} /> Looking good</span><span>from paid invoices</span></div>
                </article>
                <article className="stat-card tilt-card">
                  <div className="stat-label"><span>In your pipeline</span><span className="stat-icon peach"><BriefcaseBusiness size={15} /></span></div>
                  <strong key={activeLeads.length} className="stat-number">{money(pipelineValue)}</strong>
                  <div className="stat-foot"><span className="pill">{activeLeads.length} active leads</span><span>potential value</span></div>
                </article>
              </section>

              <section className="overview-grid">
                <article className="panel cash-flow">
                  <div className="panel-heading"><div><div className="section-kicker">THE BIG PICTURE</div><h2>Money in motion</h2><p>Your collected work over time</p></div><button className="text-button" onClick={() => setPage('Analytics')}>See analytics <ArrowRight size={14} /></button></div>
                  <div className="chart-total"><strong>{money(invoiceStats.received)}</strong><span className="positive"><ArrowUpRight size={13} /> collected so far</span></div>
                  <div className="chart" role="img" aria-label="Monthly invoice collections based on recorded paid dates">
                    <div className="month-chart">{collectedByMonth.map((month) => <div className="month-column" key={`${month.year}-${month.monthIndex}`}><strong>{month.total ? money(month.total) : ''}</strong><div className="month-bar-track"><i style={{ height: `${Math.max(month.total > 0 ? 7 : 0, month.total / highestMonth * 100)}%` }} /></div><small>{month.label}</small></div>)}</div>
                  </div>
                </article>
                <article className="panel due-panel">
                  <div className="panel-heading"><div><div className="section-kicker">A GENTLE NUDGE</div><h2>Needs a little love</h2><p>Follow-ups that could move things along</p></div><span className="due-sparkle"><Sparkles size={16} /></span></div>
                  <div className="due-list">
                    {dueInvoices.map((invoice) => (
                      <button className="due-item" key={invoice.id} onClick={() => { setPage('Invoices'); setSearch(invoice.number) }}>
                        <span className={overdue(invoice) ? 'due-icon overdue-icon' : 'due-icon'}><Clock3 size={16} /></span><span><strong>{invoice.company || invoice.client}</strong><small>{invoice.number} · {money(totalFor(invoice))} · due {prettyDate(invoice.dueDate)}</small></span><span className={overdue(invoice) ? 'due-tag' : 'due-tag due-soon'}>{overdue(invoice) ? 'Overdue' : 'Upcoming'}</span>
                      </button>
                    ))}
                    {data.leads.filter((lead) => lead.stage !== 'Client').slice(0, Math.max(0, 2 - dueInvoices.length)).map((lead) => (
                      <button className="due-item" key={lead.id} onClick={() => { setPage('Leads'); setSearch(lead.name) }}>
                        <span className="due-icon"><Mail size={15} /></span><span><strong>{lead.name}</strong><small>{lead.company} · {lead.stage.toLowerCase()}</small></span><span className="due-arrow"><ArrowRight size={15} /></span>
                      </button>
                    ))}
                    {dueInvoices.length === 0 && data.leads.every((lead) => lead.stage === 'Client') && <div className="all-clear"><CheckCircle2 size={19} /><span><strong>All caught up.</strong><small>Nothing urgent on your plate.</small></span></div>}
                  </div>
                  <button className="learn-link" onClick={() => setPage('Reminders')}>See all reminders <ArrowRight size={14} /></button>
                </article>
              </section>

              <section className="panel recent-panel">
                <div className="panel-heading"><div><div className="section-kicker">RECENT ACTIVITY</div><h2>Your latest work</h2></div><button className="text-button" onClick={() => setPage('Invoices')}>All invoices <ArrowRight size={14} /></button></div>
                <InvoiceTable invoices={data.invoices.slice(0, 4)} onPaid={markPaid} onPrint={downloadInvoice} onDraft={(invoice) => { setDrafting(invoice); askNova(`Write a friendly, polished payment reminder for ${invoice.client} at ${invoice.company}. The invoice is ${invoice.number}, for ${money(totalFor(invoice))}, due ${prettyDate(invoice.dueDate)}. Keep it under 100 words and do not claim it has been sent.`) }} />
              </section>

              <section className="quick-note">
                <Sparkles size={15} /><p><strong>A little idea from NOVA:</strong> {invoiceStats.countOverdue ? `You have ${invoiceStats.countOverdue} overdue invoice${invoiceStats.countOverdue > 1 ? 's' : ''}. A thoughtful nudge can make all the difference.` : 'A quick follow-up today could turn a warm lead into your next favorite client.'}</p><button onClick={() => askNova('Suggest one useful next action based on my current leads, invoices, and reminders.')}>Ask NOVA <ArrowRight size={13} /></button>
              </section>
            </>
          )}

          {page === 'Leads' && (
            <section className="panel page-panel">
              <div className="panel-heading page-panel-heading"><div><div className="section-kicker">THE NEXT GOOD THING</div><h2>Your people</h2><p>Every project starts with a conversation.</p></div><button className="primary-button" onClick={() => { setError(''); setModal('lead') }}><Plus size={15} /> Add a lead</button></div>
              <div className="pipeline-summary">{(['New', 'Contacted', 'Proposal', 'Client'] as LeadStage[]).map((stage) => <button className={leadStageFilter === stage ? 'pipeline-selected' : ''} key={stage} onClick={() => setLeadStageFilter(leadStageFilter === stage ? null : stage)}><span>{stage}</span><strong>{data.leads.filter((lead) => lead.stage === stage).length}</strong></button>)}<div className="avatar-stack" aria-label={`${data.leads.length} people in your pipeline`}>{data.leads.slice(0, 4).map((lead, index) => <span className={`lead-avatar avatar-${index % 4}`} key={lead.id}>{lead.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>)}</div></div>
              <div className="lead-grid">
                {filteredLeads.map((lead, index) => <article key={lead.id} className="lead-card">
                  <div className="lead-card-top"><div className={`lead-avatar avatar-${index % 4}`}>{lead.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div><button className={`like-button ${likes.includes(lead.id) ? 'liked' : ''}`} aria-label={likes.includes(lead.id) ? 'Unfavorite lead' : 'Favorite lead'} onClick={() => setLikes((current) => current.includes(lead.id) ? current.filter((id) => id !== lead.id) : [...current, lead.id])}><Heart size={16} fill={likes.includes(lead.id) ? 'currentColor' : 'none'} /></button></div>
                  <h3>{lead.name}</h3><p className="lead-company">{lead.company || 'Independent client'}</p>
                  <a className="lead-email" href={`mailto:${encodeURIComponent(lead.email)}`}><Mail size={13} />{lead.email}</a>
                  <div className="lead-card-bottom"><div><small>PROJECT VALUE</small><strong>{money(lead.value)}</strong></div><select aria-label={`Stage for ${lead.name}`} value={lead.stage} onChange={(event) => setData((current) => ({ ...current, leads: current.leads.map((item) => item.id === lead.id ? { ...item, stage: event.target.value as LeadStage } : item) }))}>{(['New', 'Contacted', 'Proposal', 'Client'] as LeadStage[]).map((stage) => <option key={stage}>{stage}</option>)}</select></div>
                  <div className="lead-card-actions"><button onClick={() => askNova(`Draft a warm introductory email to ${lead.name} at ${lead.company || 'their business'} about a potential project worth ${money(lead.value)}. Keep it personal, short, and leave placeholders for details I should add.`)}><Sparkles size={13} /> Draft intro</button><button onClick={() => removeLead(lead)} aria-label={`Remove ${lead.name}`}><Trash2 size={14} /></button></div>
                </article>)}
                <button className="add-lead-card" onClick={() => { setError(''); setModal('lead') }}><span className="add-orb"><Plus size={20} /></span><strong>Make room for a new client</strong><small>Add someone you’d love to work with.</small></button>
              </div>
              {filteredLeads.length === 0 && <EmptyState title={leadStageFilter ? `No ${leadStageFilter.toLowerCase()} leads yet` : 'No people found'} description={search ? `No leads match “${search}”. Try another name or clear your search.` : 'Add a lead to keep your next good conversation close.'} onAction={() => { setSearch(''); setLeadStageFilter(null); if (!data.leads.length) setModal('lead') }} action={search || leadStageFilter ? 'Clear filters' : 'Add a lead'} />}
            </section>
          )}

          {page === 'Invoices' && (
            <section className="panel page-panel">
              <div className="panel-heading page-panel-heading"><div><div className="section-kicker">THE BUSINESS OF GETTING PAID</div><h2>Invoices, without the awkwardness.</h2><p>One place to create, track, and follow up.</p></div><button className="primary-button" onClick={() => { setError(''); setModal('invoice') }}><FilePlus2 size={15} /> New invoice</button></div>
              <div className="invoice-overview"><div><span>Outstanding</span><strong>{money(invoiceStats.outstanding)}</strong></div><div><span>Overdue</span><strong className="text-coral">{money(invoiceStats.overdue)}</strong></div><div><span>Collected</span><strong>{money(invoiceStats.received)}</strong></div></div>
              <InvoiceTable invoices={filteredInvoices} onPaid={markPaid} onPrint={downloadInvoice} onDraft={(invoice) => { setDrafting(invoice); askNova(`Write a polite payment reminder for ${invoice.client} at ${invoice.company}. Invoice ${invoice.number}, total ${money(totalFor(invoice))}, due ${prettyDate(invoice.dueDate)}. Keep it friendly and do not say it was sent.`) }} />
              {filteredInvoices.length === 0 && <EmptyState title="No invoices here yet" description="Create your first invoice and keep all the details in one place." onAction={() => setModal('invoice')} action="Create an invoice" />}
            </section>
          )}

          {page === 'Reminders' && (
            <section className="panel page-panel">
              <div className="panel-heading page-panel-heading"><div><div className="section-kicker">YOUR FUTURE SELF SAYS THANKS</div><h2>Keep the momentum.</h2><p>Follow-ups and due dates, all in one gentle list.</p></div><button className="primary-button" onClick={() => { setError(''); setModal('reminder') }}><Plus size={15} /> Add reminder</button></div>
              <div className="reminder-list">
                {data.invoices.filter(overdue).map((invoice) => <div className="reminder-row" key={`overdue-${invoice.id}`}><button className="check-button" aria-label="Mark invoice as paid" onClick={() => markPaid(invoice)}><Check size={14} /></button><div className="reminder-copy"><strong>Follow up on {invoice.company || invoice.client}</strong><small>{invoice.number} · {money(totalFor(invoice))} · due {prettyDate(invoice.dueDate)}</small></div><span className="status-badge status-overdue">Overdue</span><button className="reminder-action" onClick={() => askNova(`Write a kind payment reminder to ${invoice.client} at ${invoice.company} for invoice ${invoice.number} totaling ${money(totalFor(invoice))}. It is overdue since ${prettyDate(invoice.dueDate)}. Keep it under 100 words and don't say it was sent.`)}><Sparkles size={14} /> Draft nudge</button></div>)}
                {data.reminders.map((reminder) => <div className={`reminder-row ${reminder.done ? 'reminder-done' : ''}`} key={reminder.id}><button className="check-button" aria-label={reminder.done ? 'Mark as not done' : 'Complete reminder'} onClick={() => toggleReminder(reminder)}><Check size={14} /></button><div className="reminder-copy"><strong>{reminder.title}</strong><small>{prettyDate(reminder.date)}</small></div><span className={reminder.done ? 'status-badge status-paid' : reminder.date < today() ? 'status-badge status-overdue' : 'status-badge status-sent'}>{reminder.done ? 'Done' : reminder.date < today() ? 'Past due' : 'Upcoming'}</span>{reminder.leadId && <button className="reminder-action" onClick={() => { const lead = data.leads.find((item) => item.id === reminder.leadId); if (lead) askNova(`Draft a thoughtful follow-up to ${lead.name} at ${lead.company} about our recent conversation.`) }}><Sparkles size={14} /> Draft nudge</button>}</div>)}
                {!data.reminders.length && !data.invoices.some(overdue) && <EmptyState title="A nice, clear runway." description="No follow-ups due. Add a reminder so future-you has one less thing to remember." onAction={() => setModal('reminder')} action="Add a reminder" />}
              </div>
            </section>
          )}

          {page === 'Analytics' && (
            <section className="analytics-content">
              <div className="stats-grid analytics-stats"><article className="stat-card"><div className="stat-label"><span>Potential work</span><BriefcaseBusiness size={16} /></div><strong className="stat-number">{money(pipelineValue)}</strong><div className="stat-foot"><span>{activeLeads.length} people</span><span>in your pipeline</span></div></article><article className="stat-card"><div className="stat-label"><span>Still to collect</span><WalletCards size={16} /></div><strong className="stat-number">{money(invoiceStats.outstanding)}</strong><div className="stat-foot"><span>{unpaidInvoices.length} invoices</span><span>awaiting payment</span></div></article><article className="stat-card"><div className="stat-label"><span>Already earned</span><CheckCircle2 size={16} /></div><strong className="stat-number">{money(invoiceStats.received)}</strong><div className="stat-foot"><span>{data.invoices.filter((item) => item.status === 'Paid').length} invoices</span><span>paid in full</span></div></article></div>
              <div className="analytics-grid"><article className="panel analytics-panel"><div className="panel-heading"><div><div className="section-kicker">THE SALES JOURNEY</div><h2>Where good conversations go</h2><p>Lead stages at a glance</p></div></div><div className="stage-bars">{(['New', 'Contacted', 'Proposal', 'Client'] as LeadStage[]).map((stage, index) => { const count = data.leads.filter((lead) => lead.stage === stage).length; const max = Math.max(1, ...(['New', 'Contacted', 'Proposal', 'Client'] as LeadStage[]).map((item) => data.leads.filter((lead) => lead.stage === item).length)); return <div className="stage-bar-row" key={stage}><span>{stage}</span><div className="stage-bar-track"><i style={{ width: `${Math.max(6, count / max * 100)}%`, animationDelay: `${index * 80}ms` }} /></div><strong>{count}</strong></div> })}</div></article>
                <article className="panel analytics-panel"><div className="panel-heading"><div><div className="section-kicker">INVOICE HEALTH</div><h2>How you’re getting paid</h2><p>Your invoice status, at a glance</p></div></div><div className="invoice-health"><div className="health-donut"><strong>{data.invoices.length}</strong><span>invoices</span></div><div className="health-legend"><span><i className="health-dot paid" />Paid <b>{data.invoices.filter((item) => item.status === 'Paid').length}</b></span><span><i className="health-dot sent" />Sent <b>{data.invoices.filter((item) => item.status === 'Sent' && !overdue(item)).length}</b></span><span><i className="health-dot late" />Overdue <b>{invoiceStats.countOverdue}</b></span></div></div></article></div>
              <div className="insight-card"><span className="nova-mini-orb"><Sparkles size={15} /></span><div><strong>Turn the numbers into a next step.</strong><p>NOVA can help you spot what to focus on next.</p></div><button className="text-button" onClick={() => askNova('Look at my lead and invoice totals. Give me one helpful, specific idea for what to focus on next.')}>Get an insight <ArrowRight size={14} /></button></div>
            </section>
          )}

          {page === 'Settings' && (
            <section className="panel settings-panel">
              <div className="panel-heading page-panel-heading"><div><div className="section-kicker">A SPACE THAT’S YOURS</div><h2>Workspace settings</h2><p>Manage your account and connections.</p></div></div>
              <div className="settings-row"><span className="settings-icon"><Users size={17} /></span><div><strong>Account</strong><small>{session?.user.email || 'Jordan Davis'} · {demoMode ? 'Local demo workspace' : 'Supabase authenticated'}</small></div><span className={demoMode ? 'connection-badge demo-badge' : 'connection-badge'}>{demoMode ? 'DEMO' : 'CONNECTED'}</span></div>
              <div className="settings-row"><span className="settings-icon nova-settings-icon"><Sparkles size={17} /></span><div><strong>NOVA · Gemini</strong><small>Messages are reviewed before sharing. API keys stay on the server.</small></div><span className={geminiReady && session && !demoMode ? 'connection-badge' : 'connection-badge demo-badge'}>{geminiReady && session && !demoMode ? 'READY' : 'SETUP NEEDED'}</span></div>
              <div className="settings-row"><span className="settings-icon"><WalletCards size={17} /></span><div><strong>Workspace storage</strong><small>{isCloudConfigured && !demoMode ? `Private Supabase workspace · ${supabaseUrl}` : 'This demo is stored in this browser only.'}</small></div><span className={isCloudConfigured && !demoMode ? 'connection-badge' : 'connection-badge demo-badge'}>{isCloudConfigured && !demoMode ? 'CLOUD' : 'LOCAL'}</span></div>
              <div className="settings-callout"><CircleHelp size={16} /><p>To enable accounts and AI, configure the values in <code>.env</code>, apply <code>supabase/schema.sql</code> in your Supabase project, and keep <code>GEMINI_API_KEY</code> server-side. See the README for setup.</p></div>
              {session && <button className="settings-signout" onClick={signOut}><LogOut size={15} /> Sign out</button>}
            </section>
          )}
        </div>
      </main>

      {modal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setModal(null); setError('') } }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading"><div><p className="eyebrow">{modal === 'lead' ? 'GROW YOUR CIRCLE' : modal === 'invoice' ? 'GOOD WORK, CLEARLY PRICED' : 'A NOTE FOR LATER'}</p><h2 id="modal-title">{modal === 'lead' ? 'Add someone new.' : modal === 'invoice' ? 'Make an invoice.' : 'Set a reminder.'}</h2></div><button className="icon-button" onClick={() => { setModal(null); setError('') }} aria-label="Close dialog"><X size={17} /></button></div>
        {modal === 'lead' && <form className="form-stack" onSubmit={addLead}><label>Contact name<input autoFocus value={leadForm.name} onChange={(event) => setField(setLeadForm, 'name', event.target.value)} placeholder="e.g. Alex Morgan" /></label><label>Business or studio<input value={leadForm.company} onChange={(event) => setField(setLeadForm, 'company', event.target.value)} placeholder="e.g. Good Things Studio" /></label><label>Email address<input type="email" value={leadForm.email} onChange={(event) => setField(setLeadForm, 'email', event.target.value)} placeholder="alex@studio.com" /></label><div className="form-columns"><label>Potential value<input type="number" min="0" value={leadForm.value} onChange={(event) => setField(setLeadForm, 'value', event.target.value)} placeholder="$ 0.00" /></label><label>Stage<select value={leadForm.stage} onChange={(event) => setField(setLeadForm, 'stage', event.target.value)}>{(['New', 'Contacted', 'Proposal', 'Client'] as LeadStage[]).map((stage) => <option key={stage}>{stage}</option>)}</select></label></div>{error && <p className="form-error error-shake">{error}</p>}<button className="primary-button modal-submit"><Plus size={15} /> Add to my leads</button></form>}
        {modal === 'invoice' && <form className="form-stack" onSubmit={addInvoice}><label>Client name<input autoFocus value={invoiceForm.client} onChange={(event) => setField(setInvoiceForm, 'client', event.target.value)} placeholder="e.g. Alex Morgan" /></label><div className="form-columns"><label>Business<input value={invoiceForm.company} onChange={(event) => setField(setInvoiceForm, 'company', event.target.value)} placeholder="Studio or company" /></label><label>Client email<input type="email" value={invoiceForm.email} onChange={(event) => setField(setInvoiceForm, 'email', event.target.value)} placeholder="alex@studio.com" /></label></div><label>What was the work?<input value={invoiceForm.description} onChange={(event) => setField(setInvoiceForm, 'description', event.target.value)} placeholder="e.g. Brand identity — final milestone" /></label><div className="form-columns"><label>Amount<input type="number" min="0.01" step="0.01" value={invoiceForm.amount} onChange={(event) => setField(setInvoiceForm, 'amount', event.target.value)} placeholder="0.00" /></label><label>Tax (%)<input type="number" min="0" max="100" step="0.1" value={invoiceForm.tax} onChange={(event) => setField(setInvoiceForm, 'tax', event.target.value)} /></label></div><label>Due date<input type="date" min={today()} value={invoiceForm.dueDate} onChange={(event) => setField(setInvoiceForm, 'dueDate', event.target.value)} /></label>{Number(invoiceForm.amount) > 0 && <div className="invoice-preview-total"><span>Invoice total incl. tax</span><strong>{money(Number(invoiceForm.amount) * (1 + (Number(invoiceForm.tax) || 0) / 100))}</strong></div>}{error && <p className="form-error error-shake">{error}</p>}<button className="primary-button modal-submit"><FilePlus2 size={15} /> Create invoice</button></form>}
        {modal === 'reminder' && <form className="form-stack" onSubmit={addReminder}><label>What should you remember?<input autoFocus value={reminderForm.title} onChange={(event) => setField(setReminderForm, 'title', event.target.value)} placeholder="e.g. Follow up after the discovery call" /></label><label>When?<input type="date" min={today()} value={reminderForm.date} onChange={(event) => setField(setReminderForm, 'date', event.target.value)} /></label>{error && <p className="form-error error-shake">{error}</p>}<button className="primary-button modal-submit"><CalendarClock size={15} /> Save reminder</button></form>}
      </section></div>}

      {drafting && <div className="draft-indicator"><span><Sparkles size={13} /></span><div><strong>Draft with NOVA</strong><small>Review it in the assistant before sharing.</small></div><button onClick={() => setDrafting(null)} aria-label="Dismiss draft prompt"><X size={14} /></button></div>}
      <NovaWidget page={page} data={data} session={session && !demoMode ? session : null} onNavigate={setPage} onNotify={notify} onDraftDone={() => setDrafting(null)} />
      {confetti && <div className="confetti-burst" aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <i key={index} style={{ '--x': `${Math.cos(index * Math.PI / 7) * (65 + index % 4 * 13)}px`, '--y': `${Math.sin(index * Math.PI / 7) * (65 + index % 4 * 13)}px`, '--r': `${index * 72}deg` } as CSSProperties} />)}</div>}
      {toast && <div className="toast"><span><Check size={14} /></span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={14} /></button></div>}
    </div>
  )
}

function InvoiceTable({ invoices, onPaid, onPrint, onDraft }: { invoices: Invoice[]; onPaid: (invoice: Invoice) => void; onPrint: (invoice: Invoice) => void; onDraft: (invoice: Invoice) => void }) {
  return <div className="invoice-table">
    <div className="invoice-table-head"><span>CLIENT / INVOICE</span><span>DUE DATE</span><span>AMOUNT</span><span>STATUS</span><span /></div>
    {invoices.map((invoice) => <div className="invoice-row" key={invoice.id}>
      <div className="invoice-client"><span className={`company-icon company-${invoice.status.toLowerCase()}`}>{invoice.status === 'Paid' ? <Check size={15} /> : <FileText size={15} />}</span><span><strong>{invoice.company || invoice.client}</strong><small>{invoice.number} · {invoice.description || 'Professional services'}</small></span></div>
      <span className={overdue(invoice) ? 'due-date overdue-date' : 'due-date'}>{prettyDate(invoice.dueDate)}</span>
      <strong className="invoice-amount">{money(totalFor(invoice))}</strong>
      <span className={`status-badge ${invoice.status === 'Paid' ? 'status-paid' : overdue(invoice) ? 'status-overdue' : invoice.status === 'Draft' ? 'status-draft' : 'status-sent'}`}>{overdue(invoice) ? 'Overdue' : invoice.status}</span>
      <div className="invoice-actions">{invoice.status !== 'Paid' && <button title="Draft a payment reminder" onClick={() => onDraft(invoice)}><Sparkles size={14} /></button>}<button title="Download invoice PDF" onClick={() => onPrint(invoice)}><Download size={14} /></button>{invoice.status !== 'Paid' && <button title="Mark invoice as paid" onClick={() => onPaid(invoice)}><CheckCircle2 size={15} /></button>}</div>
    </div>)}
  </div>
}

function EmptyState({ title, description, action, onAction }: { title: string; description: string; action: string; onAction: () => void }) {
  return <div className="empty-state"><span><FileCheck2 size={21} /></span><h3>{title}</h3><p>{description}</p><button className="text-button" onClick={onAction}>{action} <ArrowRight size={13} /></button></div>
}

export default App
