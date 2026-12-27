export type LeadStage = 'New' | 'Contacted' | 'Proposal' | 'Client'
export type InvoiceStatus = 'Draft' | 'Sent' | 'Paid'

export interface Lead {
  id: string
  name: string
  company: string
  email: string
  value: number
  stage: LeadStage
  createdAt: string
}

export interface Invoice {
  id: string
  number: string
  client: string
  company: string
  email: string
  description: string
  amount: number
  tax: number
  dueDate: string
  status: InvoiceStatus
  createdAt: string
  paidAt?: string
}

export interface Reminder {
  id: string
  title: string
  date: string
  done: boolean
  invoiceId?: string
  leadId?: string
}

export interface PayPilotData {
  leads: Lead[]
  invoices: Invoice[]
  reminders: Reminder[]
}

export interface AuthSession {
  access_token: string
  refresh_token: string
  expires_at?: number
  user: {
    id: string
    email: string
  }
}
