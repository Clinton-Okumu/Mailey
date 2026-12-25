// Marketing website URL. In local development the Site app runs on port 5174
// (the dashboard app owns 5173); production defaults to https://mailey-mail.co.ke.
const fallback = import.meta.env.DEV
  ? `${window.location.protocol}//${window.location.hostname}:5174`
  : 'https://mailey-mail.co.ke'

export const SITE_URL = (import.meta.env.VITE_SITE_URL || fallback).replace(
  /\/+$/,
  '',
)
