export const APP_URL = (
  import.meta.env.VITE_APP_URL || 'https://mailey.dev'
).replace(/\/+$/, '')

export const API_URL = (
  import.meta.env.VITE_API_URL || 'https://api.mailey.dev'
).replace(/\/+$/, '')

export const ENDPOINT = `${API_URL}/submit`
export const DOCS_URL = `${APP_URL}/docs`

export const CONTACT_EMAIL = 'forms@mailey.dev'
export const CONTACT_HREF = `mailto:${CONTACT_EMAIL}`

export const CONTACT_ACCESS_KEY = (
  import.meta.env.VITE_CONTACT_ACCESS_KEY || ''
).trim()
