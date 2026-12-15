import { useState, type FocusEvent, type FormEvent } from 'react'
import { api, ApiError, type User } from '../lib/api'
import { MaileyLogo } from './MaileyLogo'

interface AuthViewProps {
  onAuthenticated: (user: User, notice?: string) => void
}

type AuthMode = 'login' | 'register'

const SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://mailey.dev').replace(
  /\/+$/,
  '',
)

const valueProps = [
  {
    title: 'Zero Payload Storage',
    description:
      'Stateless by design. Submissions go straight to your inbox and are never saved in a database.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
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
    title: '2-Minute HTML Setup',
    description:
      'Point any static <form> or fetch() call at Mailey with your public ml_live_ key. No backend or SDK.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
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
    title: 'Built-in Spam & AI Triage',
    description:
      'Honeypot filtering, domain locking, and optional fail-open AI lead tagging with mailto: reply drafts.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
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
    title: 'Free Forever Tier',
    description:
      '250 submissions/month per access key with direct Reply-To headers and clean HTML email formatting.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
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

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [referralSource, setReferralSource] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emailInvalid, setEmailInvalid] = useState(false)
  const [passwordInvalid, setPasswordInvalid] = useState(false)

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setEmailInvalid(false)
    setPasswordInvalid(false)
  }

  const handleFieldBlur = (
    e: FocusEvent<HTMLInputElement>,
    setter: (invalid: boolean) => void,
  ) => {
    if (e.currentTarget.value.length > 0) {
      setter(!e.currentTarget.validity.valid)
    }
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    if (!form.checkValidity()) {
      const emailInput = form.elements.namedItem(
        'email',
      ) as HTMLInputElement | null
      const passInput = form.elements.namedItem(
        mode === 'register' ? 'new-password' : 'current-password',
      ) as HTMLInputElement | null
      setEmailInvalid(Boolean(emailInput && !emailInput.validity.valid))
      setPasswordInvalid(Boolean(passInput && !passInput.validity.valid))
      form.reportValidity()
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      if (mode === 'register') {
        const res = await api.register(
          email.trim(),
          password,
          referralSource || undefined,
        )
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
          'Unable to reach the Mailey API. Check that the backend is running.',
        )
      }
    } finally {
      setSubmitting(false)
    }
  }

  const isRegister = mode === 'register'

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Primary auth form (first on mobile so keyboards never obstruct the submit button) */}
          <div className="p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <div className="mb-6 flex items-center gap-3">
              <MaileyLogo className="h-10 w-10 shrink-0 shadow-xs" />
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {isRegister
                    ? 'Create your Mailey account'
                    : 'Sign in to Mailey'}
                </h1>
                <p className="text-xs text-slate-500 sm:text-sm">
                  Start receiving static form submissions in minutes.
                </p>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Authentication mode"
              className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isRegister}
                onClick={() => switchMode('login')}
                className={`rounded-lg py-2 text-sm font-medium transition ${
                  !isRegister
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isRegister}
                onClick={() => switchMode('register')}
                className={`rounded-lg py-2 text-sm font-medium transition ${
                  isRegister
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create account
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-slate-800"
                >
                  Email address
                </label>
                <span
                  id="email-hint"
                  className="mt-0.5 mb-1.5 block text-xs text-slate-500"
                >
                  Format: you@example.com
                </span>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (emailInvalid && e.target.validity.valid) {
                      setEmailInvalid(false)
                    }
                  }}
                  onBlur={(e) => handleFieldBlur(e, setEmailInvalid)}
                  aria-invalid={emailInvalid ? 'true' : 'false'}
                  aria-describedby={
                    emailInvalid ? 'email-hint email-error' : 'email-hint'
                  }
                  placeholder="you@example.com"
                  className="mailey-input block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900 focus:outline-none"
                />
                <p
                  id="email-error"
                  className={`mt-1.5 text-xs text-red-600 ${
                    emailInvalid ? 'block' : 'field-error-msg'
                  }`}
                >
                  <span role="img" aria-label="Error">
                    !
                  </span>{' '}
                  Enter an email address in the format you@example.com.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor={isRegister ? 'new-password' : 'current-password'}
                    className="block text-sm font-medium text-slate-800"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    {showPassword ? 'Hide password' : 'Show password'}
                  </button>
                </div>
                {isRegister && (
                  <span
                    id="password-rules"
                    className="mt-0.5 mb-1.5 block text-xs text-slate-500"
                  >
                    Use at least 8 characters (up to 72).
                  </span>
                )}
                <input
                  id={isRegister ? 'new-password' : 'current-password'}
                  name={isRegister ? 'new-password' : 'current-password'}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  enterKeyHint="done"
                  required
                  minLength={isRegister ? 8 : undefined}
                  maxLength={72}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (passwordInvalid && e.target.validity.valid) {
                      setPasswordInvalid(false)
                    }
                  }}
                  onBlur={(e) => handleFieldBlur(e, setPasswordInvalid)}
                  aria-invalid={passwordInvalid ? 'true' : 'false'}
                  aria-describedby={
                    isRegister
                      ? passwordInvalid
                        ? 'password-rules password-error'
                        : 'password-rules'
                      : passwordInvalid
                        ? 'password-error'
                        : undefined
                  }
                  placeholder={
                    isRegister ? 'At least 8 characters' : 'Enter your password'
                  }
                  className="mailey-input mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900 focus:outline-none"
                />
                <p
                  id="password-error"
                  className={`mt-1.5 text-xs text-red-600 ${
                    passwordInvalid ? 'block' : 'field-error-msg'
                  }`}
                >
                  <span role="img" aria-label="Error">
                    !
                  </span>{' '}
                  {isRegister
                    ? 'Password must be at least 8 characters.'
                    : 'Please enter your password.'}
                </p>
              </div>

              {isRegister && (
                <div>
                  <label
                    htmlFor="referral-source"
                    className="block text-sm font-medium text-slate-800"
                  >
                    How did you hear about us?{' '}
                    <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <select
                    id="referral-source"
                    name="referral_source"
                    value={referralSource}
                    onChange={(e) => setReferralSource(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs transition focus:border-slate-900 focus:outline-none"
                  >
                    <option value="">Select an option</option>
                    {referralOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? isRegister
                    ? 'Creating account...'
                    : 'Signing in...'
                  : isRegister
                    ? 'Create account'
                    : 'Sign in'}
              </button>

              <p className="text-center text-xs leading-relaxed text-slate-500">
                By continuing, you agree to Mailey&apos;s{' '}
                <a
                  href={`${SITE_URL}/terms`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-900"
                >
                  Terms
                </a>{' '}
                and{' '}
                <a
                  href={`${SITE_URL}/privacy`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-900"
                >
                  Privacy Policy
                </a>
                .
              </p>
            </form>
          </div>

          {/* Right-hand value-prop panel (stacks below form on mobile) */}
          <aside className="flex flex-col justify-between border-t border-slate-200 bg-slate-50/80 p-6 sm:p-8 lg:col-span-5 lg:border-t-0 lg:border-l lg:p-10">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Why Mailey?
              </h2>
              <ul className="mt-6 space-y-5">
                {valueProps.map((item) => (
                  <li key={item.title} className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-slate-100/80">
                      {item.icon}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 border-t border-slate-200 pt-5 text-xs text-slate-500">
              No credit card required · Stateless Go backend
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
