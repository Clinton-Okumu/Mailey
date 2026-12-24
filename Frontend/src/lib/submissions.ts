import type { Submission } from './api'

export interface SubmissionFieldEntry {
  key: string
  label: string
  value: string
}

export function humanizeFieldLabel(key: string): string {
  const trimmed = key.trim()
  if (!trimmed) return 'Field'
  const spaced = trimmed
    .replace(/[_.-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
  return spaced
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

function fieldPriority(key: string): number {
  const normalized = key.trim().toLowerCase().replace(/[-\s]+/g, '_')
  switch (normalized) {
    case 'name':
    case 'full_name':
    case 'fullname':
    case 'your_name':
    case 'first_name':
    case 'last_name':
      return 10
    case 'email':
    case 'e_mail':
    case 'your_email':
    case 'email_address':
      return 20
    case 'phone':
    case 'phone_number':
    case 'your_phone':
    case 'mobile':
    case 'tel':
    case 'telephone':
      return 30
    case 'company':
    case 'organisation':
    case 'organization':
      return 40
    case 'message':
    case 'comments':
    case 'comment':
    case 'details':
    case 'enquiry':
    case 'inquiry':
      return 90
  }
  return 50
}

export function orderedSubmissionFields(
  fields: Record<string, string>,
): SubmissionFieldEntry[] {
  return Object.entries(fields)
    .filter(([, value]) => value.trim() !== '')
    .map(([key, value]) => ({
      key,
      label: humanizeFieldLabel(key),
      value,
    }))
    .sort((a, b) => {
      const priority = fieldPriority(a.key) - fieldPriority(b.key)
      if (priority !== 0) return priority
      const label = a.label.localeCompare(b.label)
      if (label !== 0) return label
      return a.key.localeCompare(b.key)
    })
}

export function buildSubmissionReplyHref(sub: Submission): string {
  const params = new URLSearchParams()
  params.set('subject', `Re: ${sub.subject || sub.form_label}`)
  if (sub.ai_reply_draft) {
    params.set('body', sub.ai_reply_draft)
  }
  const encoded = params.toString().replace(/\+/g, '%20')
  return `mailto:${encodeURIComponent(sub.sender_email)}?${encoded}`
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (diffSec < 60) return 'Just now'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function formatFullTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
