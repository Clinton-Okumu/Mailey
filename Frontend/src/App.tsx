import { lazy, Suspense, useEffect, useState } from 'react'
import { AuthView } from './components/AuthView'
import { LoadingSpinner } from './components/Spinner'
import { api, type User } from './lib/api'
import { setSeo } from './lib/seo'

// The dashboard (and its sub-views) is the bulk of the bundle. Load it lazily
// so signed-out visitors arriving from the marketing site only download the
// auth screen, not every dashboard section.
const Dashboard = lazy(() =>
  import('./components/Dashboard').then((m) => ({ default: m.Dashboard })),
)
const PublicDocsPage = lazy(() =>
  import('./components/PublicDocsPage').then((m) => ({
    default: m.PublicDocsPage,
  })),
)

const SIGNED_IN_HINT_KEY = 'mailey:signed_in'

function readSignedInHint(): boolean {
  try {
    return window.localStorage.getItem(SIGNED_IN_HINT_KEY) === '1'
  } catch {
    return false
  }
}

function writeSignedInHint(signedIn: boolean) {
  try {
    if (signedIn) {
      window.localStorage.setItem(SIGNED_IN_HINT_KEY, '1')
    } else {
      window.localStorage.removeItem(SIGNED_IN_HINT_KEY)
    }
  } catch {
    // storage unavailable (private mode, etc.)
  }
}

function BootScreen() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex min-h-screen items-center justify-center gap-2.5 bg-slate-50 text-sm text-slate-500"
    >
      <LoadingSpinner label="Loading Mailey" />
      Loading Mailey...
    </div>
  )
}

const DOCS_PATH = window.location.pathname.replace(/\/+$/, '').endsWith('/docs')
const DOCS_QUERY =
  new URLSearchParams(window.location.search).get('section') === 'docs'

function parseVerifiedParam(): {
  notice: string | null
  error: string | null
} {
  const params = new URLSearchParams(window.location.search)
  const verified = params.get('verified')
  if (!verified) return { notice: null, error: null }

  switch (verified) {
    case '1':
      return {
        notice: 'Your email address is verified. Your forms are now active.',
        error: null,
      }
    case 'expired':
      return {
        notice: null,
        error:
          'That verification link has expired. Sign in and click Resend verification email to get a fresh link.',
      }
    case 'invalid':
      return {
        notice: null,
        error:
          'That verification link is invalid or has already been used.',
      }
    case 'missing':
      return {
        notice: null,
        error:
          'That verification link was missing a token. Request a new email from your dashboard.',
      }
    default:
      return {
        notice: null,
        error:
          'We could not verify your email address right now. Please try again.',
      }
  }
}

function parseGoogleErrorParam(): string | null {
  const code = new URLSearchParams(window.location.search).get('google_error')
  if (!code) return null

  switch (code) {
    case 'unconfigured':
      return 'Google sign-in is not fully configured on the server yet. Please use email for now.'
    case 'cancelled':
      return 'Google sign-in was cancelled. Please try again.'
    case 'invalid_state':
      return 'Your Google sign-in session expired. Please try again.'
    case 'conflict':
      return 'That Google account cannot be linked to this Mailey account. Try another sign-in method.'
    case 'suspended':
      return 'This account has been suspended. Contact support.'
    default:
      return "We couldn't sign in with Google. Please try again."
  }
}

export function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [initialBanner] = useState(parseVerifiedParam)
  const [googleErrorBanner] = useState(parseGoogleErrorParam)
  const [notice, setNotice] = useState<string | null>(initialBanner.notice)
  const [errorBanner, setErrorBanner] = useState<string | null>(
    initialBanner.error ?? googleErrorBanner,
  )
  const [initialResendCooldown, setInitialResendCooldown] = useState(0)
  // Capture the password-reset token once, then scrub it from the URL so it
  // does not linger in history, screenshots, or shared-machine address bars.
  const [resetToken] = useState<string | undefined>(() =>
    new URLSearchParams(window.location.search).get('reset_token') ?? undefined,
  )

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const hadStatusParam =
      params.has('verified') ||
      params.has('google_error') ||
      params.has('reset_token')
    if (hadStatusParam) {
      params.delete('verified')
      params.delete('google_error')
      params.delete('reset_token')
      const qs = params.toString()
      const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
      window.history.replaceState({}, '', cleanUrl)
    }

    let cancelled = false
    // Returning signed-in users: start fetching the dashboard chunk in
    // parallel with the session check instead of after it resolves.
    if (readSignedInHint()) {
      void import('./components/Dashboard')
    }
    api
      .me()
      .then((res) => {
        if (!cancelled) {
          writeSignedInHint(true)
          setUser(res.user)
        }
      })
      .catch(() => {
        if (!cancelled) {
          writeSignedInHint(false)
          setUser(null)
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const handleLogout = async () => {
    try {
      await api.logout()
    } catch {
      // clear local session regardless
    }
    writeSignedInHint(false)
    setUser(null)
    setNotice(null)
    setErrorBanner(null)
    setInitialResendCooldown(0)
  }

  useEffect(() => {
    const docsSeo = () => {
      const description =
        'Mailey documentation: connect HTML forms, install snippets for React, Next.js, Astro, Vue and Svelte, use magic fields, understand HTTP responses, AI spam triage, leads, and the hosted MCP server.'
      setSeo({
        title: 'Documentation — Mailey',
        description,
        path: '/docs',
        robots:
          'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        ogType: 'article',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'TechArticle',
          headline: 'Mailey Documentation',
          description,
          url: 'https://app.mailey-mail.co.ke/docs',
          inLanguage: 'en',
          publisher: {
            '@type': 'Organization',
            name: 'Mailey',
            url: 'https://mailey-mail.co.ke/',
          },
        },
      })
    }

    if (DOCS_PATH || (DOCS_QUERY && !user && !checkingSession)) {
      docsSeo()
      return
    }
    if (checkingSession) return

    if (user) {
      setSeo({ robots: 'noindex, nofollow', jsonLd: null })
      return
    }

    const description =
      'Sign in to Mailey to manage form endpoints, view submissions in your Inbox, track leads, configure domain locking, and connect AI coding agents via the hosted MCP server.'
    setSeo({
      title: 'Mailey — Form Backend Dashboard, Inbox & Leads',
      description,
      path: '/',
      robots:
        'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'Mailey Dashboard',
        url: 'https://app.mailey-mail.co.ke/',
        description,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        browserRequirements: 'Requires JavaScript.',
        publisher: {
          '@type': 'Organization',
          name: 'Mailey',
          url: 'https://mailey-mail.co.ke/',
        },
      },
    })
  }, [user, checkingSession])


  if (DOCS_PATH) {
    return (
      <Suspense fallback={<BootScreen />}>
        <PublicDocsPage />
      </Suspense>
    )
  }

  if (checkingSession) {
    return <BootScreen />
  }

  if (!user || resetToken) {
    if (DOCS_QUERY && !resetToken) {
      return (
        <Suspense fallback={<BootScreen />}>
          <PublicDocsPage />
        </Suspense>
      )
    }
    return (
      <AuthView
        resetToken={resetToken}
        initialNotice={notice}
        initialError={errorBanner}
        onAuthenticated={(authedUser, authNotice, resendAfter) => {
          writeSignedInHint(true)
          setUser(authedUser)
          setNotice(authNotice ?? null)
          setErrorBanner(null)
          setInitialResendCooldown(resendAfter ?? 0)
        }}
      />
    )
  }

  return (
    <Suspense fallback={<BootScreen />}>
      <Dashboard
        user={user}
        initialNotice={notice}
        initialError={errorBanner}
        initialResendCooldown={initialResendCooldown}
        onUserChange={setUser}
        onLogout={handleLogout}
      />
    </Suspense>
  )
}

export default App
