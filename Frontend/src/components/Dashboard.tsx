import { useEffect, useState } from 'react'
import { API_BASE_URL, api, ApiError, type AccessKey, type User } from '../lib/api'
import { CreateFormView } from './CreateFormView'
import { DashboardShell, type DashboardSection } from './DashboardShell'
import { EndpointReadyCard } from './EndpointReadyCard'
import { FormsView } from './FormsView'
import { InboxSplitView } from './InboxSplitView'
import { KeyFormDialog } from './KeyFormDialog'
import { LeadsView } from './LeadsView'
import { ModalDialog } from './ModalDialog'
import { QuickFindModal } from './QuickFindModal'
import { SnippetModal } from './SnippetModal'
import { WelcomeModal } from './WelcomeModal'
import { WorkspaceView } from './WorkspaceView'

interface DashboardProps {
  user: User
  initialNotice?: string | null
  onLogout: () => void
}

export function Dashboard({ user, initialNotice, onLogout }: DashboardProps) {
  const [section, setSection] = useState<DashboardSection>('inbox')
  const [keys, setKeys] = useState<AccessKey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null)

  const [creatingForm, setCreatingForm] = useState(false)
  const [agentKeyId, setAgentKeyId] = useState('')
  const [agentCopied, setAgentCopied] = useState(false)

  const [resending, setResending] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [quickFindOpen, setQuickFindOpen] = useState(false)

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

  // Global Cmd+K / Ctrl+K shortcut for Quick find
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setQuickFindOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const openCreateKey = () => {
    setSection('forms')
    setCreatingForm(true)
  }

  const handleSelectSection = (next: DashboardSection) => {
    setCreatingForm(false)
    setSection(next)
  }

  const handleRefreshKeys = async () => {
    setRefreshing(true)
    setError(null)
    try {
      const res = await api.listKeys()
      setKeys(res.keys)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to refresh forms.',
      )
    } finally {
      setRefreshing(false)
    }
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

  const primaryKey = keys.find((k) => k.is_active) ?? keys[0] ?? null
  const selectedAgentKey =
    keys.find((k) => k.id === agentKeyId) ?? primaryKey ?? null
  const agentPubKey = selectedAgentKey?.public_key ?? 'ml_live_your_key_here'
  const submitEndpoint = `${API_BASE_URL}/submit`

  const agentPrompt = `Integrate Mailey as the form-to-email backend for this static site.

- Endpoint: POST ${submitEndpoint}
- Public Access Key: ${agentPubKey}
- Accepted Content-Types: application/x-www-form-urlencoded, multipart/form-data, or application/json
- Include hidden field accessKey="${agentPubKey}" and hidden honeypot field _gotcha="" (style="display:none" tabindex="-1" autocomplete="off")
- Optional magic fields: subject, redirectTo, replyTo (or email for automatic Reply-To)
- For fetch() calls, set Accept: application/json and handle {"success": true}`

  const handleCopyAgentPrompt = async () => {
    try {
      await navigator.clipboard.writeText(agentPrompt)
      setAgentCopied(true)
      setTimeout(() => setAgentCopied(false), 1800)
    } catch {
      // clipboard unavailable
    }
  }

  const isInbox = section === 'inbox' && !creatingForm
  const showEndpointCard = !endpointCardDismissed && primaryKey !== null
  const hasTopBanners = !user.email_verified || Boolean(notice) || Boolean(error)

  return (
    <DashboardShell
      user={user}
      activeSection={section}
      keyCount={keys.length}
      hasActiveKey={primaryKey !== null}
      sendingTest={sendingTest}
      flush={isInbox}
      onSelectSection={handleSelectSection}
      onOpenQuickFind={() => setQuickFindOpen(true)}
      onTestForm={() => {
        if (primaryKey) void handleSendTest(primaryKey)
      }}
      onCreateKey={openCreateKey}
      onLogout={onLogout}
    >
      <div
        className={
          isInbox
            ? 'flex w-full flex-1 flex-col'
            : 'w-full space-y-6'
        }
      >
        {(hasTopBanners || (isInbox && showEndpointCard)) && (
          <div
            className={
              isInbox
                ? 'space-y-4 border-b border-slate-200 bg-slate-50 px-4 py-4 sm:px-6 lg:px-8'
                : 'space-y-4'
            }
          >
            {!user.email_verified && (
              <div
                role="status"
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 border-l-[3px] border-l-amber-500 bg-white px-5 py-4 shadow-2xs sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-900">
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
                      <rect width="20" height="16" x="2" y="4" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Verify your email address to activate form delivery
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Mailey will hold incoming submissions until{' '}
                      <strong className="font-medium text-slate-800">
                        {user.email}
                      </strong>{' '}
                      is confirmed.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendVerification}
                  className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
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

            {isInbox && showEndpointCard && primaryKey && (
              <EndpointReadyCard
                accessKey={primaryKey}
                sendingTest={sendingTest}
                onSendTest={(k) => void handleSendTest(k)}
                onOpenSettings={(k) => {
                  setEditingKey(k)
                  setFormOpen(true)
                }}
                onOpenGuide={() => setSection('agent-access')}
                onDismiss={handleDismissEndpointCard}
              />
            )}
          </div>
        )}

        {isInbox && (
          <InboxSplitView
            keys={keys}
            loading={loading}
            refreshing={refreshing}
            sendingTest={sendingTest}
            onRefresh={() => void handleRefreshKeys()}
            onSendTest={(k) => void handleSendTest(k)}
            onOpenSnippet={(k) => setSnippetKey(k)}
            onEditKey={(k) => {
              setEditingKey(k)
              setFormOpen(true)
            }}
            onToggleField={(k, field) => void handleQuickToggle(k, field)}
            onCreateKey={openCreateKey}
          />
        )}

        {section === 'leads' && (
          <LeadsView
            keys={keys}
            onToggleAI={(k) => void handleQuickToggle(k, 'ai_enabled')}
            onOpenInbox={() => setSection('inbox')}
            onCreateKey={openCreateKey}
          />
        )}

        {section === 'forms' &&
          (creatingForm ? (
            <CreateFormView
              recipientEmail={user.email}
              existingCount={keys.length}
              onBack={() => setCreatingForm(false)}
              onCreated={(created) => {
                setKeys((prev) => [created, ...prev])
                setCreatingForm(false)
                setNotice(`Created form "${created.label}".`)
                setSnippetKey(created)
              }}
            />
          ) : (
            <FormsView
              userId={user.id}
              keys={keys}
              loading={loading}
              onCreateForm={openCreateKey}
              onEditForm={(k) => {
                setEditingKey(k)
                setFormOpen(true)
              }}
              onOpenSnippet={(k) => setSnippetKey(k)}
              onDeleteForm={(k) => setDeletingKey(k)}
              onOpenGuide={() => handleSelectSection('agent-access')}
            />
          ))}

        {section === 'workspace' && (
          <WorkspaceView
            user={user}
            keys={keys}
            resending={resending}
            onResendVerification={() => void handleResendVerification()}
            onOpenForms={() => handleSelectSection('forms')}
            onOpenLeads={() => handleSelectSection('leads')}
          />
        )}

        {section === 'account' && (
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
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          user.email_verified ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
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
                  Mailey never stores your visitors&apos; form submissions or
                  attachments. On the free tier, all forms deliver exclusively to
                  your verified account email (
                  <strong className="text-slate-900">{user.email}</strong>) with
                  250 submissions per form every 30 days.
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

        {section === 'agent-access' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-8">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    AI Coding Agent Prompt
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Paste this into Cursor, Claude Code, Windsurf, or Gemini CLI
                    to wire up your form in one shot.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {keys.length > 0 && (
                    <select
                      aria-label="Select form key for agent prompt"
                      value={selectedAgentKey?.id ?? ''}
                      onChange={(e) => setAgentKeyId(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                    >
                      {keys.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyAgentPrompt}
                    className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    {agentCopied ? 'Copied!' : 'Copy prompt'}
                  </button>
                </div>
              </div>

              <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                <code>{agentPrompt}</code>
              </pre>
            </section>

            <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-4">
              <h2 className="text-sm font-bold text-slate-900">
                Reserved Magic Fields
              </h2>
              <p className="text-xs leading-relaxed text-slate-500">
                Agents and static forms can include any of these fields; Mailey
                handles them automatically and excludes them from the email body.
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
      </div>

      <WelcomeModal
        open={welcomeOpen}
        onClose={handleCloseWelcome}
        onCreateFirstKey={() => {
          handleCloseWelcome()
          openCreateKey()
        }}
      />

      <QuickFindModal
        open={quickFindOpen}
        keys={keys}
        onClose={() => setQuickFindOpen(false)}
        onNavigate={handleSelectSection}
        onCreateForm={openCreateKey}
        onOpenSnippet={(k) => setSnippetKey(k)}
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
        title="Delete form access key?"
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
            {deleting ? 'Deleting...' : 'Delete form'}
          </button>
        </div>
      </ModalDialog>
    </DashboardShell>
  )
}
