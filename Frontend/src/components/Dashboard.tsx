import { lazy, Suspense, useEffect, useState } from 'react'
import {
  api,
  ApiError,
  type AccessKey,
  type Submission,
  type SubmissionCounts,
  type TestSubmissionPayload,
  type TestSubmissionResult,
  type User,
} from '../lib/api'
import {
  buildDashboardUrl,
  parseDashboardLocation,
} from '../lib/dashboardNav'
import { DashboardShell, type DashboardSection } from './DashboardShell'
import { EndpointReadyCard } from './EndpointReadyCard'
import { InboxSplitView, type SubmissionTab } from './InboxSplitView'
import { ModalDialog } from './ModalDialog'
import { QuickFindModal } from './QuickFindModal'
import { SnippetModal } from './SnippetModal'
import { LoadingSpinner } from './Spinner'
import { WelcomeModal } from './WelcomeModal'

// Section views load on demand: the default Inbox stays in the main dashboard
// chunk, every other tab is fetched only when first opened.
const AccountView = lazy(() =>
  import('./AccountView').then((m) => ({ default: m.AccountView })),
)
const AgentAccessView = lazy(() =>
  import('./AgentAccessView').then((m) => ({ default: m.AgentAccessView })),
)
const CreateFormView = lazy(() =>
  import('./CreateFormView').then((m) => ({ default: m.CreateFormView })),
)
const DocsView = lazy(() =>
  import('./DocsView').then((m) => ({ default: m.DocsView })),
)
const FormDetailView = lazy(() =>
  import('./FormDetailView').then((m) => ({ default: m.FormDetailView })),
)
const FormsView = lazy(() =>
  import('./FormsView').then((m) => ({ default: m.FormsView })),
)
const LeadsView = lazy(() =>
  import('./LeadsView').then((m) => ({ default: m.LeadsView })),
)
const WhatsNewView = lazy(() =>
  import('./WhatsNewView').then((m) => ({ default: m.WhatsNewView })),
)
const WorkspaceView = lazy(() =>
  import('./WorkspaceView').then((m) => ({ default: m.WorkspaceView })),
)

interface DashboardProps {
  user: User
  initialNotice?: string | null
  initialError?: string | null
  initialResendCooldown?: number
  onUserChange: (user: User) => void
  onLogout: () => void
}

const INBOX_PAGE_SIZE = 20

async function loadSubmissionPage(
  tab: SubmissionTab,
  formFilter: string,
  requestedPage: number,
) {
  let page = Math.max(1, requestedPage)
  let res = await api.listSubmissions(
    tab,
    formFilter,
    INBOX_PAGE_SIZE,
    (page - 1) * INBOX_PAGE_SIZE,
  )
  const totalPages = Math.max(1, Math.ceil(res.total / INBOX_PAGE_SIZE))
  if (page > totalPages) {
    page = totalPages
    res = await api.listSubmissions(
      tab,
      formFilter,
      INBOX_PAGE_SIZE,
      (page - 1) * INBOX_PAGE_SIZE,
    )
  }
  return { res, page }
}

export function Dashboard({
  user,
  initialNotice,
  initialError,
  initialResendCooldown = 0,
  onUserChange,
  onLogout,
}: DashboardProps) {
  const [section, setSection] = useState<DashboardSection>(
    () => parseDashboardLocation().section,
  )
  const [keys, setKeys] = useState<AccessKey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(initialError ?? null)
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 8000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const [creatingForm, setCreatingForm] = useState(false)
  const [selectedFormId, setSelectedFormId] = useState<string | null>(
    () => parseDashboardLocation().formId,
  )

  // Keep the URL in sync with the active section and selected form so views
  // can be deep-linked, refreshed, and navigated with browser back/forward.
  useEffect(() => {
    const next = buildDashboardUrl(section, selectedFormId)
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (next !== current) {
      window.history.pushState(null, '', next)
    }
  }, [section, selectedFormId])

  // Browser back/forward restores the section and form from the URL.
  useEffect(() => {
    const onPopState = () => {
      const location = parseDashboardLocation()
      setSection(location.section)
      setSelectedFormId(location.formId)
      setCreatingForm(false)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  // If a deep link names a form that no longer exists, clean the URL once keys load.
  useEffect(() => {
    if (
      !loading &&
      section === 'forms' &&
      selectedFormId &&
      !keys.some((k) => k.id === selectedFormId)
    ) {
      window.history.replaceState(null, '', buildDashboardUrl(section, null))
    }
  }, [loading, section, selectedFormId, keys])

  const [resending, setResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(initialResendCooldown)
  const [checkingVerification, setCheckingVerification] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [quickFindOpen, setQuickFindOpen] = useState(false)

  // Tick down the resend verification cooldown button.
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setTimeout(
      () => setResendCooldown((prev) => Math.max(0, prev - 1)),
      1000,
    )
    return () => window.clearTimeout(timer)
  }, [resendCooldown])

  // Silently re-check verification status when returning from an email tab.
  useEffect(() => {
    if (user.email_verified) return

    let checking = false
    const check = () => {
      if (document.visibilityState !== 'visible' || checking) return
      checking = true
      api
        .me()
        .then((res) => {
          if (res.user.email_verified) {
            onUserChange(res.user)
            setError(null)
            setNotice('Your email address is verified. Your forms are now active.')
          }
        })
        .catch(() => {
          // ignore transient background check errors
        })
        .finally(() => {
          checking = false
        })
    }

    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [user.email_verified, onUserChange])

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
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [submissionCounts, setSubmissionCounts] = useState<SubmissionCounts>({
    inbox: 0,
    spam: 0,
    all: 0,
  })
  const [submissionTab, setSubmissionTab] = useState<SubmissionTab>('inbox')
  const [inboxFormFilter, setInboxFormFilter] = useState<string>('all')
  const [submissionPage, setSubmissionPage] = useState(1)
  const [submissionTotal, setSubmissionTotal] = useState(0)
  const [loadingSubmissions, setLoadingSubmissions] = useState(true)

  const handleChangeSubmissionTab = (tab: SubmissionTab) => {
    if (tab === submissionTab) return
    setLoadingSubmissions(true)
    setSubmissionTab(tab)
    setSubmissionPage(1)
  }

  const handleChangeInboxFormFilter = (keyId: string) => {
    if (keyId === inboxFormFilter) return
    setLoadingSubmissions(true)
    setInboxFormFilter(keyId)
    setSubmissionPage(1)
  }

  const handleSubmissionPageChange = (page: number) => {
    if (page === submissionPage) return
    setLoadingSubmissions(true)
    setSubmissionPage(page)
  }

  const handleDismissEndpointCard = () => {
    setEndpointCardDismissed(true)
    try {
      window.localStorage.setItem(endpointCardKey, '1')
    } catch {
      // storage unavailable
    }
  }

  const handleShowEndpointCard = () => {
    setEndpointCardDismissed(false)
    try {
      window.localStorage.removeItem(endpointCardKey)
    } catch {
      // storage unavailable
    }
  }

  const fetchSubmissions = async (
    tab: SubmissionTab,
    formFilter: string,
    page = submissionPage,
  ) => {
    setRefreshing(true)
    try {
      const { res, page: resolvedPage } = await loadSubmissionPage(
        tab,
        formFilter,
        page,
      )
      setSubmissions(res.submissions)
      setSubmissionCounts(res.counts)
      setSubmissionTotal(res.total)
      setSubmissionPage(resolvedPage)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to load submissions.',
      )
    } finally {
      setRefreshing(false)
      setLoadingSubmissions(false)
    }
  }

  const handleSendTest = async (
    targetKey: AccessKey,
    payload?: TestSubmissionPayload,
  ): Promise<TestSubmissionResult | null> => {
    setSendingTest(true)
    setError(null)
    setNotice(null)
    try {
      const result = await api.sendTestSubmission(targetKey.id, payload)
      if (result.key) {
        setKeys((prev) =>
          prev.map((k) => (k.id === targetKey.id ? result.key! : k)),
        )
      }
      if (submissionPage === 1) {
        await fetchSubmissions(submissionTab, inboxFormFilter, 1)
      } else {
        setLoadingSubmissions(true)
        setSubmissionPage(1)
      }
      setNotice(result.message)
      // Test sends count against the account-wide quota; refresh user usage.
      void api
        .me()
        .then((res) => onUserChange(res.user))
        .catch(() => undefined)
      return result
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to send test submission.',
      )
      return null
    } finally {
      setSendingTest(false)
    }
  }

  const handleUpdateSubmission = async (
    id: string,
    patch: { is_read?: boolean; is_spam?: boolean },
  ) => {
    try {
      const res = await api.updateSubmission(id, patch)
      if (patch.is_spam !== undefined) {
        await fetchSubmissions(
          submissionTab,
          inboxFormFilter,
          submissionPage,
        )
      } else {
        setSubmissions((prev) =>
          prev.map((s) => (s.id === id ? res.submission : s)),
        )
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to update submission.',
      )
    }
  }

  const handleDeleteSubmission = async (id: string) => {
    try {
      await api.deleteSubmission(id)
      await fetchSubmissions(submissionTab, inboxFormFilter, submissionPage)
      setNotice('Submission deleted.')
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to delete submission.',
      )
    }
  }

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

  useEffect(() => {
    let cancelled = false
    const requestedPage = submissionPage
    api
      .listSubmissions(
        submissionTab,
        inboxFormFilter,
        INBOX_PAGE_SIZE,
        (requestedPage - 1) * INBOX_PAGE_SIZE,
      )
      .then((res) => {
        if (cancelled) return
        const totalPages = Math.max(
          1,
          Math.ceil(res.total / INBOX_PAGE_SIZE),
        )
        if (requestedPage > totalPages) {
          setSubmissionPage(totalPages)
          return
        }
        setSubmissions(res.submissions)
        setSubmissionCounts(res.counts)
        setSubmissionTotal(res.total)
      })
      .catch(() => {
        // handled silently on initial boot
      })
      .finally(() => {
        if (!cancelled) setLoadingSubmissions(false)
      })
    return () => {
      cancelled = true
    }
  }, [submissionTab, inboxFormFilter, submissionPage])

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
    setSelectedFormId(null)
    setCreatingForm(true)
  }

  const openFormDetail = (key: AccessKey) => {
    setSection('forms')
    setCreatingForm(false)
    setSelectedFormId(key.id)
  }

  const handleSelectSection = (next: DashboardSection) => {
    setCreatingForm(false)
    setSelectedFormId(null)
    setSection(next)
  }

  const handleRefreshInbox = async () => {
    setRefreshing(true)
    setError(null)
    try {
      const [keysRes, pageRes] = await Promise.all([
        api.listKeys(),
        loadSubmissionPage(submissionTab, inboxFormFilter, submissionPage),
      ])
      setKeys(keysRes.keys)
      setSubmissions(pageRes.res.submissions)
      setSubmissionCounts(pageRes.res.counts)
      setSubmissionTotal(pageRes.res.total)
      if (pageRes.page !== submissionPage) {
        setLoadingSubmissions(true)
        setSubmissionPage(pageRes.page)
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to refresh inbox.',
      )
    } finally {
      setRefreshing(false)
    }
  }

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return
    setResending(true)
    setError(null)
    try {
      const res = await api.resendVerification()
      if (res.user) {
        onUserChange(res.user)
      }
      if (res.retry_after && res.retry_after > 0) {
        setResendCooldown(res.retry_after)
      }
      setNotice(res.message || 'Verification email sent.')
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.retryAfter && err.retryAfter > 0) {
          setResendCooldown(err.retryAfter)
        }
        setError(err.message)
      } else {
        setError('Failed to resend verification email.')
      }
    } finally {
      setResending(false)
    }
  }

  const handleCheckVerification = async () => {
    setCheckingVerification(true)
    setError(null)
    try {
      const res = await api.me()
      onUserChange(res.user)
      if (res.user.email_verified) {
        setNotice('Your email address is verified. Your forms are now active.')
      } else {
        setNotice('Still waiting for verification. Click the link in your email inbox and try again.')
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not check verification status.',
      )
    } finally {
      setCheckingVerification(false)
    }
  }

  const handleQuickToggle = async (
    key: AccessKey,
    field: 'is_active' | 'ai_enabled' | 'auto_track_leads',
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
      if (selectedFormId === deletingKey.id) {
        setSelectedFormId(null)
      }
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
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={checkingVerification}
                    onClick={() => void handleCheckVerification()}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    {checkingVerification ? 'Checking...' : 'Check status'}
                  </button>
                  <button
                    type="button"
                    disabled={resending || resendCooldown > 0}
                    onClick={() => void handleResendVerification()}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {resending
                      ? 'Sending...'
                      : resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : 'Resend verification email'}
                  </button>
                </div>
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
                onOpenSettings={openFormDetail}
                onOpenGuide={() => handleSelectSection('docs')}
                onDismiss={handleDismissEndpointCard}
              />
            )}
          </div>
        )}

        <Suspense
          fallback={
            <div
              role="status"
              aria-busy="true"
              className="flex items-center justify-center gap-2.5 py-16 text-sm text-slate-500"
            >
              <LoadingSpinner label="Loading section" />
              Loading…
            </div>
          }
        >
        {isInbox && (
          <InboxSplitView
            keys={keys}
            submissions={submissions}
            counts={submissionCounts}
            totalSubmissions={submissionTotal}
            currentPage={submissionPage}
            pageSize={INBOX_PAGE_SIZE}
            activeTab={submissionTab}
            selectedFormFilter={inboxFormFilter}
            loading={loadingSubmissions}
            refreshing={refreshing}
            endpointCardDismissed={endpointCardDismissed}
            onChangeTab={handleChangeSubmissionTab}
            onChangeFormFilter={handleChangeInboxFormFilter}
            onPageChange={handleSubmissionPageChange}
            onRefresh={() => void handleRefreshInbox()}
            onUpdateSubmission={(id, patch) =>
              void handleUpdateSubmission(id, patch)
            }
            onDeleteSubmission={(id) => void handleDeleteSubmission(id)}
            onShowEndpointCard={handleShowEndpointCard}
          />
        )}

        {section === 'leads' && (
          <LeadsView
            keys={keys}
            onToggleAutoTrack={(k) =>
              void handleQuickToggle(k, 'auto_track_leads')
            }
            onOpenInbox={() => handleSelectSection('inbox')}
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
                setSelectedFormId(created.id)
                setNotice(`Created form "${created.label}".`)
              }}
            />
          ) : selectedFormId && keys.some((k) => k.id === selectedFormId) ? (
            <FormDetailView
              key={selectedFormId}
              user={user}
              accessKey={keys.find((k) => k.id === selectedFormId)!}
              sendingTest={sendingTest}
              onBack={() => setSelectedFormId(null)}
              onUpdated={(updated, msg) => {
                setKeys((prev) =>
                  prev.map((k) => (k.id === updated.id ? updated : k)),
                )
                setNotice(msg)
              }}
              onSendTest={(k) => void handleSendTest(k)}
              onDelete={(k) => setDeletingKey(k)}
              onOpenInbox={() => {
                handleChangeInboxFormFilter(selectedFormId)
                handleSelectSection('inbox')
              }}
            />
          ) : (
            <FormsView
              user={user}
              keys={keys}
              loading={loading}
              onCreateForm={openCreateKey}
              onEditForm={openFormDetail}
              onOpenSnippet={(k) => setSnippetKey(k)}
              onDeleteForm={(k) => setDeletingKey(k)}
              onOpenGuide={() => handleSelectSection('docs')}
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
          <AccountView
            user={user}
            resending={resending}
            resendCooldown={resendCooldown}
            checkingVerification={checkingVerification}
            onUserUpdated={(updatedUser, msg) => {
              onUserChange(updatedUser)
              setNotice(msg)
            }}
            onResendVerification={() => void handleResendVerification()}
            onCheckVerification={() => void handleCheckVerification()}
            onLogout={onLogout}
          />
        )}

        {section === 'agent-access' && (
          <AgentAccessView
            keys={keys}
            onViewPlans={() => handleSelectSection('workspace')}
          />
        )}

        {section === 'whats-new' && <WhatsNewView />}

        {section === 'docs' && (
          <DocsView
            keys={keys}
            onOpenForms={() => handleSelectSection('forms')}
          />
        )}
        </Suspense>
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
        onOpenSnippet={openFormDetail}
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
