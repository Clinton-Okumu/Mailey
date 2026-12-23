import { useEffect, useState } from 'react'
import { AuthView } from './components/AuthView'
import { Dashboard } from './components/Dashboard'
import { LoadingSpinner } from './components/Spinner'
import { api, type User } from './lib/api'

export function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [notice, setNotice] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('verified') === '1'
      ? 'Your email address has been verified! Your access keys are now active.'
      : null
  })

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('verified') === '1') {
      window.history.replaceState({}, '', window.location.pathname)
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
  }

  useEffect(() => {
    if (!user && !checkingSession) {
      document.title = 'Sign in — Mailey'
    }
  }, [user, checkingSession])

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
    return (
      <AuthView
        onAuthenticated={(authedUser, authNotice) => {
          setUser(authedUser)
          if (authNotice) setNotice(authNotice)
        }}
      />
    )
  }

  return (
    <Dashboard
      user={user}
      initialNotice={notice}
      onUserChange={setUser}
      onLogout={handleLogout}
    />
  )
}

export default App
