import type { PayPilotData } from '../types'

const DATA_KEY = 'paypilot-data-v1'
const SESSION_KEY = 'paypilot-session-v1'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '')
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const isCloudConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const emptyData: PayPilotData = { leads: [], invoices: [], reminders: [] }

export const demoData: PayPilotData = {
  leads: [
    { id: 'lead-1', name: 'Maya Chen', company: 'Northstar Studio', email: 'maya@northstar.example', value: 8400, stage: 'Proposal', createdAt: '2026-12-24' },
    { id: 'lead-2', name: 'Elliot Park', company: 'Fieldwork Co.', email: 'elliot@fieldwork.example', value: 5200, stage: 'Contacted', createdAt: '2026-12-22' },
    { id: 'lead-3', name: 'Sofia Reyes', company: 'Goodwell', email: 'sofia@goodwell.example', value: 12600, stage: 'New', createdAt: '2026-12-20' },
  ],
  invoices: [
    { id: 'inv-1', number: 'PP-2026-014', client: 'Maya Chen', company: 'Northstar Studio', email: 'maya@northstar.example', description: 'Brand strategy & identity', amount: 4800, tax: 8, dueDate: '2027-01-06', status: 'Sent', createdAt: '2026-12-22' },
    { id: 'inv-2', number: 'PP-2026-013', client: 'Jordan Lee', company: 'Daybreak Coffee', email: 'jordan@daybreak.example', description: 'Website design — final milestone', amount: 3200, tax: 8, dueDate: '2026-12-25', status: 'Sent', createdAt: '2026-12-12' },
    { id: 'inv-3', number: 'PP-2026-012', client: 'Priya Shah', company: 'Goodkind', email: 'priya@goodkind.example', description: 'Monthly consulting', amount: 2400, tax: 8, dueDate: '2027-01-12', status: 'Paid', createdAt: '2026-12-10', paidAt: '2026-12-23' },
  ],
  reminders: [
    { id: 'rem-1', title: 'Check in with Elliot about the proposal', date: '2026-12-30', done: false, leadId: 'lead-2' },
    { id: 'rem-2', title: 'Send a payment follow-up to Daybreak Coffee', date: '2026-12-29', done: false, invoiceId: 'inv-2' },
  ],
}

export function readSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) as AuthSession : null
  } catch {
    return null
  }
}

export function writeSession(session: AuthSession | null) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  else localStorage.removeItem(SESSION_KEY)
}

export function readLocalData(): PayPilotData {
  try {
    const raw = localStorage.getItem(DATA_KEY)
    return raw ? { ...emptyData, ...JSON.parse(raw) } as PayPilotData : demoData
  } catch {
    return demoData
  }
}

export function writeLocalData(data: PayPilotData) {
  localStorage.setItem(DATA_KEY, JSON.stringify(data))
}

async function authRequest(path: string, body: Record<string, unknown>) {
  if (!isCloudConfigured) throw new Error('Add your Supabase URL and anon key to enable accounts.')
  const response = await fetch(`${supabaseUrl}/auth/v1/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: supabaseAnonKey! },
    body: JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.msg || result.message || result.error_description || 'Authentication failed.')
  return result
}

export async function signIn(email: string, password: string): Promise<AuthSession> {
  const result = await authRequest('token?grant_type=password', { email, password })
  const session = { ...result, expires_at: Math.floor(Date.now() / 1000) + result.expires_in } as AuthSession
  writeSession(session)
  return session
}

export async function signUp(email: string, password: string): Promise<AuthSession | null> {
  const result = await authRequest('signup', { email, password })
  if (!result.access_token) return null
  const session = { ...result, expires_at: Math.floor(Date.now() / 1000) + result.expires_in } as AuthSession
  writeSession(session)
  return session
}

export async function refreshSession(session: AuthSession): Promise<AuthSession> {
  if (!session.expires_at || session.expires_at > Math.floor(Date.now() / 1000) + 60) return session
  const result = await authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token })
  const refreshed = { ...result, expires_at: Math.floor(Date.now() / 1000) + result.expires_in } as AuthSession
  writeSession(refreshed)
  return refreshed
}

export async function loadCloudData(session: AuthSession): Promise<PayPilotData> {
  const response = await fetch(`${supabaseUrl}/rest/v1/workspaces?select=data&user_id=eq.${encodeURIComponent(session.user.id)}`, {
    headers: { apikey: supabaseAnonKey!, Authorization: `Bearer ${session.access_token}` },
  })
  if (!response.ok) throw new Error('Could not load your workspace from Supabase.')
  const rows = await response.json()
  return rows[0]?.data ? { ...emptyData, ...rows[0].data } as PayPilotData : emptyData
}

export async function saveCloudData(session: AuthSession, data: PayPilotData) {
  const response = await fetch(`${supabaseUrl}/rest/v1/workspaces?on_conflict=user_id`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey!,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ user_id: session.user.id, data }),
  })
  if (!response.ok) throw new Error('Could not save your workspace to Supabase.')
}

export function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}
