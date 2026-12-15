import { useEffect, useState } from 'react'
import { API_BASE_URL, api, ApiError, type AccessKey, type User } from '../lib/api'
import { DashboardShell, type DashboardSection } from './DashboardShell'
import { EndpointReadyCard } from './EndpointReadyCard'
import { KeyFormDialog } from './KeyFormDialog'
import { ModalDialog } from './ModalDialog'
import { SnippetModal } from './SnippetModal'
import { WelcomeModal } from './WelcomeModal'

interface DashboardProps {
  user: User
  initialNotice?: string | null
  onLogout: () => void
}

export function Dashboard({ user, initialNotice, onLogout }: DashboardProps) {
  const [section, setSection] = useState<DashboardSection>('overview')
  const [keys, setKeys] = useState<AccessKey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all')
  const [quickstartKeyId, setQuickstartKeyId] = useState('')
  const [quickstartTab, setQuickstartTab] = useState<'html' | 'fetch'>('html')
  const [quickstartCopied, setQuickstartCopied] = useState(false)

  const [resending, setResending] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const welcomeStorageKey = `mailey:welcome_seen:${user.id}`
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(welcomeStorageKey) !== '1'
    } catch {
      return false
    }
  })

  const handleCloseWelcome = () => {
    setWelcomeOpen(false)
    try {
      window.localStorage.setItem(welcomeStorageKey, '1')
    } catch {
      // storage unavailable
    }
  }

  const endpointCardKey = `mailey:endpoint_card_dismissed:${user.id}`
  const [endpointCardDismissed, setEndpointCardDismissed] = useState<boolean>(
    () => {
      try {
        return window.localStorage.getItem(endpointCardKey) === '1'
      } catch {
        return false
      }
    },
  )
  const [sendingTest, setSendingTest] = useState(false)

  const handleDismissEndpointCard = () => {
    setEndpointCardDismissed(true)
    try {
      window.localStorage.setItem(endpointCardKey, '1')
    } catch {
      // storage unavailable
    }
  }

  const handleSendTest = async (targetKey: AccessKey) => {
    setSendingTest(true)
    setError(null)
    setNotice(null)
    try {
      await api.sendTestSubmission(targetKey.public_key, targetKey.label)
      setKeys((prev) =>
        prev.map((k) =>
          k.id === targetKey.id
            ? { ...k, monthly_count: k.monthly_count + 1 }
            : k,
        ),
      )
      setNotice(
        `Test submission sent to ${targetKey.recipient_email} via "${targetKey.label}". Check your inbox!`,
      )
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to send test submission.',
      )
    } finally {
      setSendingTest(false)
    }
  }

  const [formOpen, setFormOpen] = useState(false)
  const [editingKey, setEditingKey] = useState<AccessKey | null>(null)
  const [snippetKey, setSnippetKey] = useState<AccessKey | null>(null)
  const [deletingKey, setDeletingKey] = useState<AccessKey | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .listKeys()
      .then((res) => {
        if (!cancelled) setKeys(res.keys)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load access keys.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const openCreateKey = () => {
    setEditingKey(null)
    setFormOpen(true)
  }

  const handleResendVerification = async () => {
    setResending(true)
    setError(null)
    try {
      const res = await api.resendVerification()
      setNotice(res.message || 'Verification email sent.')
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to resend verification email.',
      )
    } finally {
      setResending(false)
    }
  }

  const handleCopyKey = async (key: AccessKey) => {
    try {
      await navigator.clipboard.writeText(key.public_key)
      setCopiedId(key.id)
      setTimeout(
        () => setCopiedId((curr) => (curr === key.id ? null : curr)),
        1800,
      )
    } catch {
      // clipboard unavailable
    }
  }

  const handleSavedKey = (saved: AccessKey, isEdit: boolean) => {
    setKeys((prev) =>
      isEdit ? prev.map((k) => (k.id === saved.id ? saved : k)) : [saved, ...prev],
    )
    setNotice(
      isEdit
        ? `Updated "${saved.label}".`
        : `Created access key "${saved.label}".`,
    )
  }

  const handleQuickToggle = async (
    key: AccessKey,
    field: 'is_active' | 'ai_enabled',
  ) => {
    setError(null)
    try {
      const res = await api.updateKey(key.id, { [field]: !key[field] })
      setKeys((prev) => prev.map((k) => (k.id === key.id ? res.key : k)))
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to update access key.',
      )
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingKey) return
    setDeleting(true)
    setError(null)
    try {
      await api.deleteKey(deletingKey.id)
      setKeys((prev) => prev.filter((k) => k.id !== deletingKey.id))
      setNotice(`Deleted "${deletingKey.label}".`)
      setDeletingKey(null)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete access key.',
      )
    } finally {
      setDeleting(false)
    }
  }

  const activeCount = keys.filter((k) => k.is_active).length
  const totalSubmissions = keys.reduce((acc, k) => acc + k.monthly_count, 0)
  const totalCapacity = keys.reduce((acc, k) => acc + k.monthly_limit, 0)

  const filteredKeys = keys.filter((k) => {
    if (statusFilter === 'active' && !k.is_active) return false
    if (statusFilter === 'paused' && k.is_active) return false
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return (
      k.label.toLowerCase().includes(q) ||
      k.public_key.toLowerCase().includes(q) ||
      k.allowed_domains.some((d) => d.toLowerCase().includes(q))
    )
  })

  const selectedQuickstartKey =
    keys.find((k) => k.id === quickstartKeyId) ?? keys[0] ?? null
  const activePubKey =
    selectedQuickstartKey?.public_key ?? 'ml_live_your_key_here'
  const submitEndpoint = `${API_BASE_URL}/submit`

  const quickstartHTML = `<form action="${submitEndpoint}" method="POST">
  <input type="hidden" name="accessKey" value="${activePubKey}" />
  <input type="text" name="_gotcha" style="display:none" tabindex="-1" autocomplete="off" />

  <label>Name <input type="text" name="name" required /></label>
  <label>Email <input type="email" name="email" required /></label>
  <label>Message <textarea name="message" required></textarea></label>

  <button type="submit">Send Message</button>
</form>`

  const quickstartFetch = `const res = await fetch("${submitEndpoint}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
  body: JSON.stringify({
    accessKey: "${activePubKey}",
    subject: "New inquiry",
    name: "Jane Doe",
    email: "jane@example.com",
    message: "Hello from my static site!",
  }),
});

const data = await res.json();
console.log(data.success);`

  const activeQuickstartCode =
    quickstartTab === 'html' ? quickstartHTML : quickstartFetch

  const handleCopyQuickstart = async () => {
    try {
      await navigator.clipboard.writeText(activeQuickstartCode)
      setQuickstartCopied(true)
      setTimeout(() => setQuickstartCopied(false), 1800)
    } catch {
      // clipboard unavailable
    }
  }

  const renderKeyGrid = (items: AccessKey[]) => {
    if (loading) {
      return (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading access keys...
        </div>
      )
    }

    if (items.length === 0) {
      const isFiltered = keys.length > 0
      return (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            {isFiltered ? 'No matching access keys' : 'No access keys yet'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            {isFiltered
              ? 'Try clearing your search query or switching the status filter.'
              : 'Create your first access key to get a ready-to-paste HTML form snippet for your static website.'}
          </p>
          {!isFiltered && (
            <button
              type="button"
              onClick={openCreateKey}
              className="mt-5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Create your first access key
            </button>
          )}
        </div>
      )
    }

    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {items.map((key) => {
          const pct = Math.min(
            100,
            Math.round((key.monthly_count / Math.max(1, key.monthly_limit)) * 100),
          )
          return (
            <article
              key={key.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-semibold text-slate-900">
                      {key.label}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        key.is_active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {key.is_active ? 'Active' : 'Paused'}
                    </span>
                    {key.ai_enabled && (
                      <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        AI Triage
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <code className="max-w-full truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-800">
                      {key.public_key}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyKey(key)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                      {copiedId === key.id ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSnippetKey(key)}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    Snippet
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingKey(key)
                      setFormOpen(true)
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingKey(key)}
                    className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">
                      Monthly quota
                    </span>
                    <span className="font-mono text-slate-700">
                      {key.monthly_count} / {key.monthly_limit} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 90 ? 'bg-red-500' : 'bg-slate-900'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-2 sm:items-end">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-500">Domains:</span>
                    {key.allowed_domains.length === 0 ? (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        Any domain
                      </span>
                    ) : (
                      key.allowed_domains.map((domain) => (
                        <span
                          key={domain}
                          className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                        >
                          {domain}
                        </span>
                      ))
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <button
                      type="button"
                      onClick={() => handleQuickToggle(key, 'is_active')}
                      className="font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
                    >
                      {key.is_active ? 'Pause key' : 'Resume key'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickToggle(key, 'ai_enabled')}
                      className="font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
                    >
                      {key.ai_enabled ? 'Disable AI' : 'Enable AI'}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    )
  }

  const primaryKey = keys.find((k) => k.is_active) ?? keys[0] ?? null

  return (
    <DashboardShell
      user={user}
      activeSection={section}
      keyCount={keys.length}
      hasActiveKey={primaryKey !== null}
      sendingTest={sendingTest}
      onSelectSection={setSection}
      onTestForm={() => {
        if (primaryKey) void handleSendTest(primaryKey)
      }}
      onCreateKey={openCreateKey}
      onLogout={onLogout}
    >
      <div className="w-full space-y-6">
        {!user.email_verified && (
          <div
            role="status"
            className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center"
          >
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                Verify your email address to activate form delivery
              </h2>
              <p className="mt-0.5 text-xs text-amber-800">
                Mailey will reject incoming submissions until{' '}
                <strong>{user.email}</strong> is verified.
              </p>
            </div>
            <button
              type="button"
              disabled={resending}
              onClick={handleResendVerification}
              className="shrink-0 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-800 disabled:opacity-60"
            >
              {resending ? 'Sending...' : 'Resend verification email'}
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-950"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="text-xs font-semibold text-red-700 hover:text-red-950"
            >
              Dismiss
            </button>
          </div>
        )}

        {section === 'overview' && (
          <>
            {!endpointCardDismissed && primaryKey && (
              <EndpointReadyCard
                accessKey={primaryKey}
                sendingTest={sendingTest}
                onSendTest={(k) => void handleSendTest(k)}
                onOpenSettings={(k) => {
                  setEditingKey(k)
                  setFormOpen(true)
                }}
                onOpenGuide={() => setSection('quickstart')}
                onDismiss={handleDismissEndpointCard}
              />
            )}

            <section
              aria-label="Account summary"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
            >
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <p className="text-xs font-medium text-slate-500">
                  Active Access Keys
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {activeCount}
                  <span className="ml-1.5 text-sm font-normal text-slate-400">
                    / {keys.length} total
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <p className="text-xs font-medium text-slate-500">
                  Monthly Submissions
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {totalSubmissions}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <p className="text-xs font-medium text-slate-500">
                  Monthly Capacity
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {totalCapacity || 250}
                  <span className="ml-1.5 text-xs font-normal text-slate-400">
                    msgs/mo
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <p className="text-xs font-medium text-slate-500">
                  Recipient Inbox
                </p>
                <p className="mt-2 truncate text-sm font-semibold text-slate-900">
                  {user.email}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {user.email_verified ? 'Verified and ready' : 'Pending verification'}
                </p>
              </div>
            </section>

            <section aria-labelledby="overview-keys-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="overview-keys-heading"
                    className="text-base font-bold text-slate-900"
                  >
                    Your Access Keys
                  </h2>
                  <p className="text-xs text-slate-500">
                    Each public <code className="font-mono">ml_live_...</code> key routes form submissions straight to your inbox.
                  </p>
                </div>
                {keys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSection('keys')}
                    className="text-xs font-semibold text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
                  >
                    Manage all keys &rarr;
                  </button>
                )}
              </div>
              {renderKeyGrid(keys)}
            </section>
          </>
        )}

        {section === 'keys' && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <label htmlFor="key-search" className="visually-hidden">
                  Search access keys
                </label>
                <input
                  id="key-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by label, domain, or ml_live_ key..."
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div
                role="group"
                aria-label="Filter by status"
                className="inline-flex rounded-xl bg-slate-100 p-1"
              >
                {(['all', 'active', 'paused'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      statusFilter === status
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {renderKeyGrid(filteredKeys)}
          </section>
        )}

        {section === 'quickstart' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-8">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-3">
                  <div
                    role="tablist"
                    aria-label="Snippet format"
                    className="inline-flex rounded-xl bg-slate-100 p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={quickstartTab === 'html'}
                      onClick={() => setQuickstartTab('html')}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        quickstartTab === 'html'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      HTML Form
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={quickstartTab === 'fetch'}
                      onClick={() => setQuickstartTab('fetch')}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        quickstartTab === 'fetch'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      JavaScript fetch()
                    </button>
                  </div>

                  {keys.length > 0 && (
                    <select
                      aria-label="Select access key for snippet"
                      value={selectedQuickstartKey?.id ?? ''}
                      onChange={(e) => setQuickstartKeyId(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                    >
                      {keys.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCopyQuickstart}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {quickstartCopied ? 'Copied!' : 'Copy snippet'}
                </button>
              </div>

              <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-slate-100">
                <code>{activeQuickstartCode}</code>
              </pre>
            </section>

            <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-4">
              <h2 className="text-sm font-bold text-slate-900">
                Reserved Magic Fields
              </h2>
              <p className="text-xs leading-relaxed text-slate-500">
                Include any of these optional fields in your form or JSON payload. Mailey processes them automatically and excludes them from the email table.
              </p>
              <dl className="divide-y divide-slate-100 text-xs">
                {[
                  ['accessKey', 'Required public ml_live_ key identifying the form.'],
                  ['subject', 'Customizes the outbound notification email subject.'],
                  ['redirectTo', 'URL to 302-redirect after browser form submit.'],
                  ['replyTo / email', 'Sets the Reply-To header so you reply directly.'],
                  ['honeypot / _gotcha', 'Hidden anti-spam trap; silently drops bots.'],
                ].map(([field, desc]) => (
                  <div key={field} className="py-2.5">
                    <dt className="font-mono font-semibold text-slate-900">
                      {field}
                    </dt>
                    <dd className="mt-0.5 text-slate-600">{desc}</dd>
                  </div>
                ))}
              </dl>
            </aside>
          </div>
        )}

        {section === 'settings' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <h2 className="text-base font-bold text-slate-900">
                Account &amp; Verification
              </h2>
              <dl className="mt-4 divide-y divide-slate-100 text-sm">
                <div className="flex items-center justify-between py-3">
                  <dt className="text-slate-500">Email address</dt>
                  <dd className="font-medium text-slate-900">{user.email}</dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-slate-500">Verification status</dt>
                  <dd>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        user.email_verified
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {user.email_verified ? 'Verified' : 'Unverified'}
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-slate-500">Current plan</dt>
                  <dd className="font-semibold uppercase text-slate-900">
                    {user.plan}
                  </dd>
                </div>
              </dl>

              {!user.email_verified && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendVerification}
                  className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {resending ? 'Sending...' : 'Resend verification email'}
                </button>
              )}
            </section>

            <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Stateless Privacy &amp; Limits
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Mailey never stores your visitors&apos; form submissions or attachments. On the free tier, all access keys deliver exclusively to your verified account email (<strong className="text-slate-900">{user.email}</strong>) with 250 submissions per key every 30 days.
                </p>
              </div>
              <div className="mt-6 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={onLogout}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Sign out of Mailey
                </button>
              </div>
            </section>
          </div>
        )}
      </div>

      <WelcomeModal
        open={welcomeOpen}
        onClose={handleCloseWelcome}
        onCreateFirstKey={() => {
          handleCloseWelcome()
          openCreateKey()
        }}
      />

      <KeyFormDialog
        key={editingKey ? editingKey.id : formOpen ? 'new-key' : 'closed'}
        open={formOpen}
        editingKey={editingKey}
        recipientEmail={user.email}
        onClose={() => setFormOpen(false)}
        onSaved={handleSavedKey}
      />

      <SnippetModal
        accessKey={snippetKey}
        onClose={() => setSnippetKey(null)}
      />

      <ModalDialog
        open={deletingKey !== null}
        onClose={() => setDeletingKey(null)}
        maxWidthClass="max-w-md"
        title="Delete access key?"
        description={
          deletingKey
            ? `Forms using "${deletingKey.label}" (${deletingKey.public_key}) will immediately stop accepting submissions.`
            : undefined
        }
      >
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeletingKey(null)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDelete}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {deleting ? 'Deleting...' : 'Delete key'}
          </button>
        </div>
      </ModalDialog>
    </DashboardShell>
  )
}
