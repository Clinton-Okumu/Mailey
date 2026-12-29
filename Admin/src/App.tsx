import { useEffect, useState } from 'react'
import { AdminLogin } from './components/AdminLogin'
import { AdminShell } from './components/AdminShell'
import { BootScreen } from './components/BootScreen'
import { MaileyLogo } from './components/MaileyLogo'
import { api, ApiError, type AdminUser } from './lib/api'

type Phase = 'checking' | 'signed-out' | 'forbidden' | 'admin'

export function App() {
  const [phase, setPhase] = useState<Phase>('checking')
  const [admin, setAdmin] = useState<AdminUser | null>(null)
  const [bootError, setBootError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const check = async () => {
      try {
        const res = await api.me()
        if (cancelled) return
        if (!res.user.is_admin) {
          setPhase('forbidden')
          return
        }
        // Confirm the server-side admin guard accepts this session too.
        try {
          const adminRes = await api.adminMe()
          if (cancelled) return
          setAdmin(adminRes.admin)
          setPhase('admin')
        } catch (err) {
          if (cancelled) return
          if (err instanceof ApiError && err.status === 403) {
            setPhase('forbidden')
            return
          }
          throw err
        }
      } catch (err) {
        if (cancelled) return
        if (!(err instanceof ApiError && err.status === 401)) {
          setBootError(
            err instanceof ApiError
              ? err.message
              : 'Could not reach the Mailey API. Check your connection and try again.',
          )
        }
        setPhase('signed-out')
      }
    }
    void check()
    return () => {
      cancelled = true
    }
  }, [])

  const handleLogin = async (
    email: string,
    password: string,
  ): Promise<string | null> => {
    try {
      const res = await api.login(email, password)
      if (!res.user.is_admin) {
        await api.logout().catch(() => undefined)
        return 'This account does not have admin access.'
      }
      const adminRes = await api.adminMe()
      setAdmin(adminRes.admin)
      setBootError(null)
      setPhase('admin')
      return null
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) {
          return 'This account does not have admin access.'
        }
        return err.message
      }
      return 'Could not reach the Mailey API. Check your connection and try again.'
    }
  }

  const finishAdminSignIn = async (
    user: AdminUser,
  ): Promise<string | null> => {
    if (!user.is_admin) {
      await api.logout().catch(() => undefined)
      return 'This account does not have admin access.'
    }
    const adminRes = await api.adminMe()
    setAdmin(adminRes.admin)
    setBootError(null)
    setPhase('admin')
    return null
  }

  const handleCredential = async (
    credential: string,
  ): Promise<string | null> => {
    try {
      const res = await api.googleAuth(credential)
      return await finishAdminSignIn(res.user)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) {
          return 'This account does not have admin access.'
        }
        return err.message
      }
      return 'Could not reach the Mailey API. Check your connection and try again.'
    }
  }

  const handleLogout = async () => {
    try {
      await api.logout()
    } catch {
      // clear local state regardless
    }
    setAdmin(null)
    setPhase('signed-out')
  }

  if (phase === 'checking') return <BootScreen />

  if (phase === 'forbidden') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-2xl sm:rounded-3xl sm:p-10">
          <MaileyLogo className="mx-auto h-12 w-12" />
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900 sm:text-[1.7rem]">
            Admin access required
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            This account does not have admin access. Sign in with an
            authorized account to continue.
          </p>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="mt-5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Sign out
          </button>
        </div>
      </main>
    )
  }

  if (phase === 'admin' && admin) {
    return <AdminShell admin={admin} onLogout={() => void handleLogout()} />
  }

  return (
    <AdminLogin
      onLogin={handleLogin}
      onCredential={handleCredential}
      initialError={bootError}
    />
  )
}

export default App
