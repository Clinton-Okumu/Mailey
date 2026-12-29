export const APP_URL = (
  import.meta.env.VITE_APP_URL || 'https://app.mailey-mail.co.ke'
).replace(/\/+$/, '')

// Use a runtime localhost check instead of import.meta.env.DEV: the build-time
// prerender pass runs through a dev server where DEV is true, which baked
// localhost URLs into the static HTML and caused React hydration mismatches.
const isLocalDev =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')

export const API_URL = (
  import.meta.env.VITE_API_URL ||
  (isLocalDev ? 'http://localhost:8080' : 'https://api.mailey-mail.co.ke')
).replace(/\/+$/, '')

export const ENDPOINT = `${API_URL}/submit`
export const DOCS_URL = `${APP_URL}/docs`

export const CONTACT_EMAIL = 'forms@mailey-mail.co.ke'
export const CONTACT_HREF = `mailto:${CONTACT_EMAIL}`

// Public access key for the "Contact form" on the marketing site. Safe to
// embed in client-side code, but supplied via env (VITE_CONTACT_ACCESS_KEY)
// so no real key is committed to the repo.
export const CONTACT_ACCESS_KEY = (
  import.meta.env.VITE_CONTACT_ACCESS_KEY || ''
).trim()
