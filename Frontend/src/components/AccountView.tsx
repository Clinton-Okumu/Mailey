import { useState, type FormEvent } from 'react'
import { api, ApiError, type EmailPrefs, type User } from '../lib/api'
import { ModalDialog } from './ModalDialog'

interface AccountViewProps {
  user: User
  resending: boolean
  resendCooldown?: number
  checkingVerification?: boolean
  onUserUpdated: (user: User, notice: string) => void
  onResendVerification: () => void
  onCheckVerification?: () => void
  onLogout: () => void
}

const DEFAULT_PREFS: EmailPrefs = {
  product_updates: false,
  setup_help: true,
  submission_notifications: true,
  quota_alerts: true,
}

const COMMON_TIMEZONES = [
  'UTC',
  'Africa/Nairobi',
  'Africa/Lagos',
  'Africa/Johannesburg',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
]

function computeInitials(fullName: string, email: string): string {
  const trimmed = fullName.trim()
  if (trimmed) {
    const parts = trimmed.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    }
    return trimmed.slice(0, 2).toUpperCase()
  }
  const local = email.split('@')[0] || 'M'
  return local.slice(0, 2).toUpperCase()
}

export function AccountView({
  user,
  resending,
  resendCooldown = 0,
  checkingVerification = false,
  onUserUpdated,
  onResendVerification,
  onCheckVerification,
  onLogout,
}: AccountViewProps) {
  const initialPrefs: EmailPrefs = {
    ...DEFAULT_PREFS,
    ...(user.email_prefs || {}),
  }

  const [fullName, setFullName] = useState(user.full_name || '')
  const [timezone, setTimezone] = useState(user.timezone || 'UTC')
  const [prefs, setPrefs] = useState<EmailPrefs>(initialPrefs)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Password change state
  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  // Data export state
  const [exporting, setExporting] = useState(false)

  // Delete account modal state
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)

  const browserTz =
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const timezoneOptions = Array.from(
    new Set(['UTC', browserTz, timezone, ...COMMON_TIMEZONES]),
  )

  const isDirty =
    fullName.trim() !== (user.full_name || '').trim() ||
    timezone !== (user.timezone || 'UTC') ||
    prefs.product_updates !== initialPrefs.product_updates ||
    prefs.setup_help !== initialPrefs.setup_help ||
    prefs.submission_notifications !== initialPrefs.submission_notifications ||
    prefs.quota_alerts !== initialPrefs.quota_alerts

  const handleDiscard = () => {
    setFullName(user.full_name || '')
    setTimezone(user.timezone || 'UTC')
    setPrefs(initialPrefs)
    setError(null)
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      const res = await api.updateProfile({
        full_name: fullName.trim(),
        timezone,
        email_prefs: prefs,
      })
      onUserUpdated(res.user, 'Account preferences saved.')
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to save account changes.',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setPasswordError(null)
    setPasswordMessage(null)
    setChangingPassword(true)
    try {
      const res = await api.changePassword(currentPassword, newPassword)
      setPasswordMessage(res.message || 'Password updated.')
      setCurrentPassword('')
      setNewPassword('')
      setShowPasswordForm(false)
    } catch (err) {
      setPasswordError(
        err instanceof ApiError ? err.message : 'Failed to update password.',
      )
    } finally {
      setChangingPassword(false)
    }
  }

  const handleExportData = async () => {
    setExporting(true)
    setError(null)
    try {
      const data = await api.exportData()
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json;charset=utf-8;',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `mailey-account-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to export account data.',
      )
    } finally {
      setExporting(false)
    }
  }

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return
    setDeletingAccount(true)
    setError(null)
    try {
      await api.deleteAccount()
      setDeleteOpen(false)
      onLogout()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete account.',
      )
      setDeletingAccount(false)
    }
  }

  const initials = computeInitials(fullName, user.email)
  const hasPassword = user.has_password !== false

  const toggleItems: {
    key: keyof EmailPrefs
    title: string
    description: string
  }[] = [
    {
      key: 'product_updates',
      title: 'Send me product updates and launch news',
      description: 'New features and product announcements.',
    },
    {
      key: 'setup_help',
      title: 'Setup help',
      description: 'Tips while setting up your first form endpoint.',
    },
    {
      key: 'submission_notifications',
      title: 'Form submission notifications',
      description: 'An email for every submission to the forms you own.',
    },
    {
      key: 'quota_alerts',
      title: 'Usage and quota alerts',
      description:
        'Warnings as you near your monthly limit or when submissions are rate-limited.',
    },
  ]

  return (
    <div className="w-full space-y-8 pb-12">
      {/* Page header + Discard / Save changes */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Personal account
          </h2>
          <p className="mt-1 max-w-xl text-sm text-slate-500">
            Profile, security, timezone, and notification preferences across your
            Mailey workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isDirty || saving}
            onClick={handleDiscard}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Discard
          </button>
          <button
            type="button"
            disabled={!isDirty || saving}
            onClick={() => void handleSave()}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {passwordMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {passwordMessage}
        </div>
      )}

      {/* 1. Profile */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Profile</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            How your name and initials appear in the dashboard.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-8">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white">
              {initials}
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              Initials are auto-generated from your name.
              <br />
              Custom avatars aren&apos;t supported yet.
            </p>
          </div>

          <div className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="account-full-name"
                className="block text-xs font-medium text-slate-700"
              >
                Full name
              </label>
              <input
                id="account-full-name"
                type="text"
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={user.email.split('@')[0]}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="account-email"
                className="block text-xs font-medium text-slate-700"
              >
                Email
              </label>
              <input
                id="account-email"
                type="email"
                value={user.email}
                readOnly
                className="mt-1.5 block w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      user.email_verified ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  {user.email_verified
                    ? 'Verified recipient email'
                    : 'Verification pending'}
                </span>
                {!user.email_verified && (
                  <div className="flex flex-wrap items-center gap-3">
                    {onCheckVerification && (
                      <button
                        type="button"
                        disabled={checkingVerification}
                        onClick={onCheckVerification}
                        className="font-medium text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-slate-900 disabled:opacity-50"
                      >
                        {checkingVerification ? 'Checking...' : 'Check status'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={resending || resendCooldown > 0}
                      onClick={onResendVerification}
                      className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 disabled:opacity-50"
                    >
                      {resending
                        ? 'Sending...'
                        : resendCooldown > 0
                          ? `Resend in ${resendCooldown}s`
                          : 'Resend verification email'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Security */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Security</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Sign-in credentials and active session controls.
          </p>
        </div>

        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-8">
          <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {hasPassword ? 'Email & password' : 'Google sign-in'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {hasPassword
                    ? `Signed in as ${user.email} with HTTP-only JWT session cookie.`
                    : `Signed in as ${user.email} with Google. Password sign-in is not set up for this account.`}
                </p>
              </div>
              {hasPassword ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordForm((v) => !v)
                    setPasswordError(null)
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {showPasswordForm ? 'Cancel' : 'Change password'}
                </button>
              ) : (
                <span className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-500">
                  Google account
                </span>
              )}
            </div>

            {showPasswordForm && (
              <form
                onSubmit={handleChangePassword}
                className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                {passwordError && (
                  <p className="text-xs font-medium text-red-600">
                    {passwordError}
                  </p>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="current-pw"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Current password
                    </label>
                    <input
                      id="current-pw"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-pw"
                      className="block text-xs font-medium text-slate-700"
                    >
                      New password (8+ chars)
                    </label>
                    <input
                      id="new-pw"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      maxLength={72}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {changingPassword ? 'Updating...' : 'Update password'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Current session
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Sign out of Mailey on this browser.
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </section>

      {/* 3. Notification timezone */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">
            Notification timezone
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            The default timezone used for notification timestamps across your
            forms.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-8">
          <label
            htmlFor="account-timezone"
            className="block text-xs font-medium text-slate-700"
          >
            Timezone
          </label>
          <select
            id="account-timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900"
          >
            {timezoneOptions.map((tz) => (
              <option key={tz} value={tz}>
                {tz === 'UTC' ? 'UTC (default)' : tz}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-500">
            Select the account default for notification emails and dashboard
            timestamps.
          </p>
        </div>
      </section>

      {/* 4. Email preferences */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">
            Email preferences
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Choose which emails Mailey sends to {user.email}.
          </p>
        </div>

        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-8">
          {toggleItems.map((item) => {
            const checked = prefs[item.key]
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.description}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={item.title}
                  onClick={() =>
                    setPrefs((prev) => ({
                      ...prev,
                      [item.key]: !prev[item.key],
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                    checked ? 'bg-slate-900' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                      checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )
          })}

          <div className="bg-slate-50/70 px-4 py-4 text-xs leading-relaxed text-slate-500 sm:px-6">
            <p className="font-semibold text-slate-800">Always sent</p>
            <p className="mt-1">
              These keep your account and forms working, so they can&apos;t be
              turned off:
            </p>
            <ul className="mt-2 space-y-1">
              <li>
                <strong className="font-medium text-slate-700">
                  Security and account
                </strong>{' '}
                &mdash; Email verification and password changes.
              </li>
              <li>
                <strong className="font-medium text-slate-700">
                  Service alerts
                </strong>{' '}
                &mdash; Rate limits or quota blocks that stop forms from
                delivering.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 5. Your data */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Your data</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Download a copy of everything Mailey holds for your account — your
            data portability right under GDPR.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-8">
          <p className="text-xs leading-relaxed text-slate-600">
            Download a JSON file containing your account profile, form access
            keys, stored submissions, and tracked leads.
          </p>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportData()}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {exporting ? 'Preparing export...' : 'Download my data (JSON)'}
          </button>
        </div>
      </section>

      {/* 6. Delete account */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-red-700">Delete account</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Permanent. Removes your profile, forms, submissions, and tracked
            leads.
          </p>
        </div>

        <div className="rounded-2xl border border-red-200 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-8">
          <p className="text-xs leading-relaxed text-slate-600">
            This permanently deletes your profile, all{' '}
            <code className="font-mono">ml_live_</code> form endpoints,
            submissions, and leads. It cannot be undone.
          </p>
          <button
            type="button"
            onClick={() => {
              setDeleteConfirmText('')
              setDeleteOpen(true)
            }}
            className="mt-4 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
          >
            Delete my account
          </button>
        </div>
      </section>

      <ModalDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        maxWidthClass="max-w-md"
        title="Delete your Mailey account?"
        description="This permanently removes your account, all forms, submissions, and leads. Type DELETE below to confirm."
      >
        <div className="space-y-4">
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE to confirm"
            className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-red-600"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                deletingAccount ||
                deleteConfirmText.trim().toUpperCase() !== 'DELETE'
              }
              onClick={() => void handleDeleteAccount()}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deletingAccount ? 'Deleting...' : 'Delete permanently'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  )
}
