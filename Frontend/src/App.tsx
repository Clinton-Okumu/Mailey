import { useEffect, useState } from 'react'
import { AuthView } from './components/AuthView'
import { Dashboard } from './components/Dashboard'
import { PublicDocsPage } from './components/PublicDocsPage'
import { LoadingSpinner } from './components/Spinner'
import { api, type User } from './lib/api'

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

export function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [initialBanner] = useState(parseVerifiedParam)
  const [notice, setNotice] = useState<string | null>(initialBanner.notice)
  const [errorBanner, setErrorBanner] = useState<string | null>(
    initialBanner.error,
  )
  const [initialResendCooldown, setInitialResendCooldown] = useState(0)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('verified')) {
      params.delete('verified')
      const qs = params.toString()
      const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
      window.history.replaceState({}, '', cleanUrl)
    }

    let cancelled = false
    api
      .me()
      .then((res) => {
        if (!cancelled) setUser(res.user)
      })
      .catch(() => {
        if (!cancelled) setUser(null)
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
    setUser(null)
    setNotice(null)
    setErrorBanner(null)
    setInitialResendCooldown(0)
  }

  useEffect(() => {
    if (DOCS_PATH || (DOCS_QUERY && !user && !checkingSession)) {
      document.title = 'Documentation — Mailey'
      return
    }
    if (!user && !checkingSession) {
      document.title = 'Sign in — Mailey'
    }
  }, [user, checkingSession])

  if (DOCS_PATH) {
    return <PublicDocsPage />
  }

  if (checkingSession) {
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

  if (!user) {
    if (DOCS_QUERY) {
      return <PublicDocsPage />
    }
    return (
      <AuthView
        initialNotice={notice}
        initialError={errorBanner}
        onAuthenticated={(authedUser, authNotice, resendAfter) => {
          setUser(authedUser)
          setNotice(authNotice ?? null)
          setErrorBanner(null)
          setInitialResendCooldown(resendAfter ?? 0)
        }}
      />
    )
  }

  return (
    <Dashboard
      user={user}
      initialNotice={notice}
      initialError={errorBanner}
      initialResendCooldown={initialResendCooldown}
      onUserChange={setUser}
      onLogout={handleLogout}
    />
  )
}

export default App
