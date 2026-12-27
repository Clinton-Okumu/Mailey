import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  api,
  API_BASE_URL,
  ApiError,
  type AccountType,
  type User,
} from '../lib/api'
import {
  getGoogleAccountsId,
  GOOGLE_CLIENT_ID,
  loadGoogleIdentityScript,
  USE_GOOGLE_REDIRECT,
} from '../lib/googleIdentity'
import { useTheme } from '../lib/theme'
import { useUserInvalidSync } from '../lib/useUserInvalidSync'
import { MaileyLogo } from './MaileyLogo'
import { ThemeToggle } from './ThemeToggle'

interface AuthViewProps {
  resetToken?: string
  initialNotice?: string | null
  initialError?: string | null
  onAuthenticated: (
    user: User,
    notice?: string,
    retryAfter?: number,
  ) => void
}

const SHOULD_AUTOFOCUS_EMAIL =
  typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches

type AuthMode = 'login' | 'register' | 'forgot' | 'reset'

function authModeFromLocation(): AuthMode {
  const params = new URLSearchParams(window.location.search)
  if (params.get('reset_token')) return 'reset'
  const mode = params.get('mode')
  if (mode === 'forgot') return 'forgot'
  if (mode === 'register' || mode === 'signup') return 'register'
  return 'login'
}

function authModeUrl(mode: AuthMode): string {
  const url = new URL(window.location.href)
  url.searchParams.delete('reset_token')
  if (mode === 'register') url.searchParams.set('mode', 'register')
  else if (mode === 'forgot') url.searchParams.set('mode', 'forgot')
  else url.searchParams.delete('mode')
  return `${url.pathname}${url.search}${url.hash}`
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

const socialButtonClass =
  'flex h-10 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 shadow-2xs transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60'

const valueProps = [
  {
    title: 'Forms, minus the backend',
    description:
      'Point an HTML form at Mailey and get clean email notifications. No servers, no database, no glue code.',
    icon: (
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
        <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
    ),
  },
  {
    title: 'Live in two minutes',
    description:
      'Drop in your public key, add one endpoint, and start receiving submissions — no SDK or build step.',
    icon: (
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
        <polyline points="4 17 10 11 4 5" />
        <line x1="12" x2="20" y1="19" y2="19" />
      </svg>
    ),
  },
  {
    title: 'Spam stays out',
    description:
      'Smart honeypots, domain locks, and optional AI triage keep bots and junk out of your inbox.',
    icon: (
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
        <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
  {
    title: 'Free to start, kind to your wallet',
    description:
      '250 submissions every month on the free tier, with direct Reply-To headers and crisp HTML emails.',
    icon: (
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
        <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
        <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      </svg>
    ),
  },
]

const referralOptions = [
  'Search Engine (Google, Bing, etc.)',
  'Social Media (X / Twitter, LinkedIn)',
  'AI Suggestions (ChatGPT, Claude, Gemini, etc.)',
  'Friend or Colleague',
  'Blog or Article',
  'GitHub',
  'Product Hunt',
  'YouTube',
  'Reddit',
  'Other',
]

export function AuthView({
  resetToken,
  initialNotice,
  initialError,
  onAuthenticated,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(authModeFromLocation)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accountType, setAccountType] = useState<AccountType>('personal')
  const [referralSource, setReferralSource] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [googleSubmitting, setGoogleSubmitting] = useState(false)
  const [googleReady, setGoogleReady] = useState(false)
  const [googleFailed, setGoogleFailed] = useState(false)
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null)
  const [error, setError] = useState<string | null>(initialError ?? null)
  const formRef = useRef<HTMLFormElement>(null)
  const googleButtonRef = useRef<HTMLDivElement>(null)
  const googleCallbackRef = useRef<(credential: string) => void>(() => {})
  const { rendered: renderedTheme } = useTheme()
  useUserInvalidSync(formRef)
  const isRegister = mode === 'register'
  const isForgot = mode === 'forgot'
  const isReset = mode === 'reset'
  const isLogin = mode === 'login'
  const isResetFlow = isForgot || isReset
  const showSocial = isLogin || isRegister
  const activeResetToken =
    resetToken ??
    new URLSearchParams(window.location.search).get('reset_token') ??
    ''
  const busy = submitting || googleSubmitting
  const googleOverlayActive =
    showSocial &&
    !USE_GOOGLE_REDIRECT &&
    Boolean(GOOGLE_CLIENT_ID) &&
    !googleFailed &&
    googleReady

  useEffect(() => {
    const onPopState = () => setMode(authModeFromLocation())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    document.title = isRegister
      ? 'Create account — Mailey'
      : isForgot
        ? 'Forgot password — Mailey'
        : isReset
          ? 'Reset password — Mailey'
          : 'Sign in — Mailey'
  }, [isRegister, isForgot, isReset])

  const switchMode = (next: AuthMode) => {
    if (next === mode || busy) return
    if (mode === 'reset') {
      window.location.assign(authModeUrl(next))
      return
    }
    setMode(next)
    setPassword('')
    setShowPassword(false)
    setError(null)
    setNotice(null)
    try {
      window.history.pushState({}, '', authModeUrl(next))
    } catch {
      // Ignore history failures; mode still switches for this page.
    }
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (busy) return
    setError(null)
    setNotice(null)
    setSubmitting(true)
    try {
      if (mode === 'register') {
        const res = await api.register(
          email.trim(),
          password,
          referralSource || undefined,
          accountType,
        )
        onAuthenticated(res.user, res.message, res.retry_after)
      } else if (mode === 'forgot') {
        const res = await api.forgotPassword(email.trim())
        setNotice(res.message)
      } else if (mode === 'reset') {
        if (!activeResetToken) {
          setError(
            'This password reset link is missing its token. Request a new reset link.',
          )
          return
        }
        const res = await api.resetPassword(activeResetToken, password)
        try {
          const url = new URL(window.location.href)
          url.searchParams.delete('reset_token')
          url.searchParams.delete('mode')
          window.history.replaceState(
            {},
            '',
            `${url.pathname}${url.search}${url.hash}`,
          )
        } catch {
          // Ignore history failures; authentication still succeeds.
        }
        onAuthenticated(res.user, res.message)
      } else {
        const res = await api.login(email.trim(), password)
        onAuthenticated(res.user)
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError(
          "We couldn't reach Mailey. Check your connection and try again.",
        )
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleCredential = async (credential: string) => {
    if (busy) return
    setError(null)
    setNotice(null)
    setGoogleSubmitting(true)
    try {
      const res = await api.googleAuth({
        credential,
        accountType: isRegister ? accountType : undefined,
        referralSource: isRegister
          ? referralSource.trim() || undefined
          : undefined,
      })
      onAuthenticated(res.user, res.message)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "We couldn't sign in with Google. Please try again.",
      )
    } finally {
      setGoogleSubmitting(false)
    }
  }

  const handleGoogleButtonClick = () => {
    if (busy) return
    setNotice(null)
    if (!GOOGLE_CLIENT_ID) {
      setError('Google sign-in is not configured yet.')
      return
    }
    if (USE_GOOGLE_REDIRECT) {
      const params = new URLSearchParams()
      if (isRegister) {
        params.set('mode', 'register')
        params.set('account_type', accountType)
        const referral = referralSource.trim()
        if (referral) params.set('referral_source', referral)
      }
      const query = params.toString()
      setGoogleSubmitting(true)
      window.location.assign(
        `${API_BASE_URL}/api/v1/auth/google/start${query ? `?${query}` : ''}`,
      )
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

  const handleForgotPassword = () => {
    switchMode('forgot')
  }

  useEffect(() => {
    googleCallbackRef.current = (credential: string) => {
      void handleGoogleCredential(credential)
    }
  })

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !showSocial || USE_GOOGLE_REDIRECT) return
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
          context: isRegister ? 'signup' : 'signin',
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
        const width = Math.min(
          Math.max(container.clientWidth || 320, 240),
          400,
        )
        googleId.renderButton(container, {
          type: 'standard',
          theme: renderedTheme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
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
  }, [showSocial, isRegister, renderedTheme])

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-slate-50 px-3 pt-14 pb-8 sm:px-6 sm:pt-16 sm:pb-10">
      <div className="absolute top-3 right-3 z-20 sm:top-6 sm:right-6">
        <ThemeToggle variant="floating" />
      </div>

      <div className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl sm:rounded-3xl">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Primary auth form (first on mobile so keyboards never obstruct the submit button) */}
          <div className="p-5 sm:p-8 lg:col-span-7 lg:p-10">
            <div className="mb-6 flex items-start gap-3.5 sm:mb-7 sm:gap-4">
              <MaileyLogo className="h-11 w-11 shrink-0 shadow-xs sm:h-12 sm:w-12" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                  Mailey
                </p>
                <h1 className="mt-0.5 text-xl leading-tight font-bold tracking-tight text-slate-900 sm:text-[1.7rem]">
                  {isRegister
                    ? 'Start catching every inquiry'
                    : isForgot
                      ? 'Forgot your password?'
                      : isReset
                        ? 'Choose a new password'
                        : 'Welcome back to Mailey'}
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500 sm:text-sm">
                  {isRegister
                    ? 'Create your account and go live in about two minutes.'
                    : isForgot
                      ? "Enter your account email and we'll send you a secure reset link."
                      : isReset
                        ? 'Set a new password for your Mailey account.'
                        : 'Sign in to check your forms, inbox, and leads.'}
                </p>
              </div>
            </div>

            {showSocial && (
              <div
                role="group"
                aria-label="Authentication mode"
                className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:mb-6"
              >
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={!isRegister}
                  onClick={() => switchMode('login')}
                  className={`rounded-lg py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    !isRegister
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={isRegister}
                  onClick={() => switchMode('register')}
                  className={`rounded-lg py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    isRegister
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Create account
                </button>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                <svg
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                <span>{notice}</span>
              </div>
            )}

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

            {showSocial && (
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
                    <div
                      ref={googleButtonRef}
                      className={`absolute inset-0 flex items-center justify-center overflow-hidden opacity-0 ${
                        googleOverlayActive && !busy
                          ? ''
                          : 'pointer-events-none'
                      }`}
                    />
                  </div>
                </div>
                <div
                  className="mt-5 flex items-center gap-3"
                  aria-hidden="true"
                >
                  <span className="h-px flex-1 bg-slate-200" />
                  <span className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">
                    or continue with email
                  </span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>
              </div>
            )}

            <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
              {!isReset && (
                <div className="mailey-field">
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Email address
                  </label>
                  <span
                    id="email-hint"
                    className="mt-0.5 block text-xs text-slate-500"
                  >
                    {isRegister
                      ? "We'll send your verification link here."
                      : 'Use the email address tied to your account.'}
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
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="username"
                      autoFocus={SHOULD_AUTOFOCUS_EMAIL}
                      spellCheck={false}
                      enterKeyHint="next"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-describedby="email-hint"
                      data-error="email-error"
                      placeholder="you@example.com"
                      className="mailey-input block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900"
                    />
                  </div>
                  <p
                    id="email-error"
                    className="field-error-msg mt-1.5 text-xs text-red-600"
                  >
                    <span role="img" aria-label="Error">
                      !
                    </span>{' '}
                    Enter an email address in the format you@example.com.
                  </p>
                </div>
              )}

              {!isForgot && (
                <div className="mailey-field">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor={
                        isRegister
                          ? 'new-password'
                          : isReset
                            ? 'reset-password'
                            : 'current-password'
                      }
                      className="block text-sm font-medium text-slate-800"
                    >
                      {isReset ? 'New password' : 'Password'}
                    </label>
                    {isLogin && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-xs font-semibold text-slate-600 underline decoration-slate-300 underline-offset-2 transition hover:text-slate-900 hover:decoration-slate-900"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  {(isRegister || isReset) && (
                    <span
                      id="password-rules"
                      className="mt-0.5 block text-xs text-slate-500"
                    >
                      Use at least 8 characters (up to 72).
                    </span>
                  )}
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
                      id={
                        isRegister
                          ? 'new-password'
                          : isReset
                            ? 'reset-password'
                            : 'current-password'
                      }
                      name={
                        isRegister
                          ? 'new-password'
                          : isReset
                            ? 'reset-password'
                            : 'current-password'
                      }
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        isRegister || isReset
                          ? 'new-password'
                          : 'current-password'
                      }
                      enterKeyHint="done"
                      required
                      minLength={isRegister || isReset ? 8 : undefined}
                      maxLength={72}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      aria-describedby={
                        isRegister || isReset ? 'password-rules' : undefined
                      }
                      data-error="password-error"
                      placeholder={
                        isRegister || isReset
                          ? 'At least 8 characters'
                          : 'Enter your password'
                      }
                      className="mailey-input block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-11 pl-10 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      title={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                    >
                      {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>
                  <p
                    id="password-error"
                    className="field-error-msg mt-1.5 text-xs text-red-600"
                  >
                    <span role="img" aria-label="Error">
                      !
                    </span>{' '}
                    {isRegister
                      ? 'Password must be at least 8 characters.'
                      : isReset
                        ? 'New password must be at least 8 characters.'
                        : 'Please enter your password.'}
                  </p>
                </div>
              )}

              {isRegister && (
                <div className="mailey-field">
                  <label
                    htmlFor="account-type"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Account type
                  </label>
                  <span
                    id="account-type-hint"
                    className="mt-0.5 block text-xs text-slate-500"
                  >
                    Choose the option that best describes how you&apos;ll use
                    Mailey.
                  </span>
                  <div className="relative mt-1.5">
                    <select
                      id="account-type"
                      name="account_type"
                      value={accountType}
                      onChange={(e) =>
                        setAccountType(e.target.value as AccountType)
                      }
                      aria-describedby="account-type-hint"
                      className="block w-full appearance-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900"
                    >
                      <option value="personal">
                        Personal — for individuals and personal projects
                      </option>
                      <option value="organization">
                        Organization — for teams, agencies, and companies
                      </option>
                    </select>
                    <svg
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </div>
                </div>
              )}

              {isRegister && (
                <div className="mailey-field">
                  <label
                    htmlFor="referral-source"
                    className="block text-sm font-medium text-slate-800"
                  >
                    How did you hear about us?{' '}
                    <span className="font-normal text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <div className="relative mt-1.5">
                    <select
                      id="referral-source"
                      name="referral_source"
                      value={referralSource}
                      onChange={(e) => setReferralSource(e.target.value)}
                      className="block w-full appearance-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900"
                    >
                      <option value="">Select an option</option>
                      {referralOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                    <svg
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </div>
                </div>
              )}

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
                {submitting
                  ? isRegister
                    ? 'Creating your account...'
                    : isForgot
                      ? 'Sending reset link...'
                      : isReset
                        ? 'Resetting password...'
                        : 'Signing you in...'
                  : isRegister
                    ? 'Create my account'
                    : isForgot
                      ? 'Send reset link'
                      : isReset
                        ? 'Reset password'
                        : 'Sign in'}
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

              {isResetFlow && (
                <p className="text-center text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 transition hover:text-slate-900 hover:decoration-slate-900"
                  >
                    Back to sign in
                  </button>
                </p>
              )}

              {!isResetFlow && (
                <p className="text-center text-xs leading-relaxed text-slate-500">
                  {isRegister
                    ? 'By creating an account, you agree to our '
                    : 'By signing in, you agree to our '}
                  <a
                    href="/terms"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-900"
                  >
                    Terms
                  </a>{' '}
                  and{' '}
                  <a
                    href="/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-900"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
              )}
            </form>
          </div>

          {/* Right-hand value-prop panel (desktop only; phones go straight to the form) */}
          <aside className="auth-brand-panel relative hidden flex-col justify-between overflow-hidden border-t p-7 text-slate-100 sm:p-9 lg:col-span-5 lg:flex lg:border-t-0 lg:border-l">
            <div className="relative">
              <h2 className="text-2xl leading-tight font-bold tracking-tight text-white sm:text-3xl">
                Less plumbing.
                <br />
                More inbox.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Turn any HTML form into clean, spam-free email notifications —
                without a backend to babysit.
              </p>

              <ul className="mt-8 space-y-5">
                {valueProps.map((item) => (
                  <li key={item.title} className="flex items-start gap-3.5">
                    <div className="auth-value-icon mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                      {item.icon}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <ul className="relative mt-9 flex flex-wrap gap-2 border-t border-white/10 pt-5 text-[11px] font-medium text-slate-300">
              {[
                '2-minute setup',
                '250 free submissions / month',
                'No credit card',
              ].map((item) => (
                <li
                  key={item}
                  className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 whitespace-nowrap"
                >
                  {item}
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </div>
  )
}
