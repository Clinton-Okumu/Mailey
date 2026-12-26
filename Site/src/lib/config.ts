export const APP_URL = (
  import.meta.env.VITE_APP_URL || 'https://app.mailey-mail.co.ke'
).replace(/\/+$/, '')

export const API_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:8080' : 'https://api.mailey-mail.co.ke')
).replace(/\/+$/, '')

export const ENDPOINT = `${API_URL}/submit`
export const DOCS_URL = `${APP_URL}/docs`

export const CONTACT_EMAIL = 'forms@mailey-mail.co.ke'
export const CONTACT_HREF = `mailto:${CONTACT_EMAIL}`

// Public access key for the "Contact form" on the marketing site. Safe to
// embed in client-side code; override with VITE_CONTACT_ACCESS_KEY if needed.
const DEFAULT_CONTACT_ACCESS_KEY =
  'ml_live_5357c0648eab5f15d6d55c1fcd91acdd'

export const CONTACT_ACCESS_KEY = (
  import.meta.env.VITE_CONTACT_ACCESS_KEY || DEFAULT_CONTACT_ACCESS_KEY
).trim()
