import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  getGoogleAccountsId,
  GOOGLE_CLIENT_ID,
  loadGoogleIdentityScript,
} from '../lib/googleIdentity'
import { MaileyLogo } from './MaileyLogo'

interface AdminLoginProps {
  onLogin: (email: string, password: string) => Promise<string | null>
  onCredential: (credential: string) => Promise<string | null>
  initialError?: string | null
}

const SHOULD_AUTOFOCUS_EMAIL =
  typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches

// Same button treatment as the dashboard's AuthView.
const socialButtonClass =
  'flex h-10 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 shadow-2xs transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60'

function GoogleIcon() {
  return (
    <span
      aria-hidden="true"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
        />
      </svg>
    </span>
  )
}

function EyeIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.73 5.08a10.74 10.74 0 0 1 11.21 6.57 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.45 2.49" />
      <path d="M14.08 14.16a3 3 0 0 1-4.24-4.24" />
      <path d="M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14" />
      <path d="m2 2 20 20" />
    </svg>
  )
}

export function AdminLogin({
  onLogin,
  onCredential,
  initialError,
}: AdminLoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(initialError ?? null)
  const [submitting, setSubmitting] = useState(false)
  const [googleSubmitting, setGoogleSubmitting] = useState(false)
  const [googleReady, setGoogleReady] = useState(false)
  const [googleFailed, setGoogleFailed] = useState(false)
  const googleButtonRef = useRef<HTMLDivElement>(null)
  const googleCallbackRef = useRef<(credential: string) => void>(() => {})

  const busy = submitting || googleSubmitting
  const googleOverlayActive =
    Boolean(GOOGLE_CLIENT_ID) &&
    !googleSubmitting &&
    !googleFailed &&
    googleReady

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setSubmitting(true)
    setError(null)
    const failure = await onLogin(email.trim(), password)
    if (failure) {
      setError(failure)
      setSubmitting(false)
    }
  }

  const handleGoogleButtonClick = () => {
    if (busy) return
    if (!GOOGLE_CLIENT_ID) {
      setError('Google sign-in is not configured yet.')
      return
    }
    if (googleFailed) {
      setError('Google sign-in failed to load. Please refresh and try again.')
      return
    }
    if (!googleReady) {
      setError('Google sign-in is still loading. Please try again in a moment.')
    }
  }

  useEffect(() => {
    googleCallbackRef.current = (credential: string) => {
      if (busy) return
      setError(null)
      setGoogleSubmitting(true)
      void onCredential(credential).then((failure) => {
        if (failure) {
          setError(failure)
          setGoogleSubmitting(false)
        }
      })
    }
  })

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return
    let cancelled = false

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled) return
        const googleId = getGoogleAccountsId()
        const container = googleButtonRef.current
        if (!googleId || !container) return

        googleId.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: 'popup',
          context: 'signin',
          callback: (response) => {
            if (response.credential) {
              googleCallbackRef.current(response.credential)
              return
            }
            setError(
              'Google sign-in did not return a credential. Please try again.',
            )
          },
        })
        container.replaceChildren()
        const width = Math.min(Math.max(container.clientWidth || 320, 200), 400)
        googleId.renderButton(container, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          logo_alignment: 'center',
          width,
        })
        setGoogleReady(true)
      })
      .catch(() => {
        if (cancelled) return
        setGoogleFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-slate-50 px-3 pt-14 pb-8 sm:px-6 sm:pt-16 sm:pb-10">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl sm:rounded-3xl">
        <div className="p-5 sm:p-8 lg:p-10">
          <div className="mb-6 flex items-start gap-3.5 sm:mb-7 sm:gap-4">
            <MaileyLogo className="h-11 w-11 shrink-0 shadow-xs sm:h-12 sm:w-12" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                Mailey
              </p>
              <h1 className="mt-0.5 text-xl leading-tight font-bold tracking-tight text-slate-900 sm:text-[1.7rem]">
                Admin sign in
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 sm:text-sm">
                Sign in to manage Mailey users and usage.
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <svg
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4" />
                <path d="M12 16h.01" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <div className="mb-5">
            <div className="mx-auto flex w-full max-w-[400px] flex-col gap-3">
              <div className="relative">
                <button
                  type="button"
                  tabIndex={googleOverlayActive ? -1 : undefined}
                  aria-hidden={googleOverlayActive || undefined}
                  disabled={busy}
                  onClick={handleGoogleButtonClick}
                  className={socialButtonClass}
                >
                  <GoogleIcon />
                  {googleSubmitting
                    ? 'Signing in with Google...'
                    : 'Continue with Google'}
                </button>
                {GOOGLE_CLIENT_ID && (
                  <div
                    ref={googleButtonRef}
                    className={`absolute inset-0 flex items-center justify-center overflow-hidden opacity-0 ${
                      googleOverlayActive && !busy
                        ? ''
                        : 'pointer-events-none'
                    }`}
                  />
                )}
              </div>
            </div>
            <div className="mt-5 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-slate-200" />
              <span className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">
                or continue with email
              </span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="mailey-field">
              <label
                htmlFor="admin-email"
                className="block text-sm font-medium text-slate-800"
              >
                Email address
              </label>
              <span
                id="admin-email-hint"
                className="mt-0.5 block text-xs text-slate-500"
              >
                Use the email address tied to your admin account.
              </span>
              <div className="relative mt-1.5">
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoFocus={SHOULD_AUTOFOCUS_EMAIL}
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-describedby="admin-email-hint"
                  data-error="admin-email-error"
                  placeholder="you@example.com"
                  className="mailey-input block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900"
                />
              </div>
              <p
                id="admin-email-error"
                className="field-error-msg mt-1.5 text-xs text-red-700"
              >
                <span role="img" aria-label="Error">
                  !
                </span>{' '}
                Enter an email address in the format you@example.com.
              </p>
            </div>

            <div className="mailey-field">
              <label
                htmlFor="admin-password"
                className="block text-sm font-medium text-slate-800"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  data-error="admin-password-error"
                  placeholder="Enter your password"
                  className="mailey-input block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-11 pl-10 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              <p
                id="admin-password-error"
                className="field-error-msg mt-1.5 text-xs text-red-700"
              >
                <span role="img" aria-label="Error">
                  !
                </span>{' '}
                Please enter your password.
              </p>
            </div>

            <button
              type="submit"
              disabled={busy}
              aria-busy={submitting}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && (
                <svg
                  aria-hidden="true"
                  className="h-4 w-4 motion-safe:animate-spin"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="9"
                    stroke="currentColor"
                    strokeOpacity="0.25"
                    strokeWidth="2.5"
                  />
                  <path
                    d="M21 12a9 9 0 0 0-9-9"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              {submitting ? 'Signing you in...' : 'Sign in'}
              {!submitting && (
                <svg
                  aria-hidden="true"
                  className="h-4 w-4 transition group-hover:translate-x-0.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14" />
                  <path d="m13 6 6 6-6 6" />
                </svg>
              )}
            </button>

            <p className="text-center text-xs leading-relaxed text-slate-500">
              Sign-in only — no sign-up. Authorized Mailey staff only.
            </p>
          </form>
        </div>
      </div>
    </div>
  )
}
