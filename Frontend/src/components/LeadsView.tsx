import { useEffect, useState } from 'react'
import {
  api,
  ApiError,
  type AccessKey,
  type Lead,
  type LeadCounts,
  type LeadStage,
  type Submission,
} from '../lib/api'
import { formatShortDate, LEAD_STAGES } from '../lib/leads'
import { formatShortTime } from '../lib/submissions'
import { LeadDetailModal, type LeadDetailUpdates } from './LeadDetailModal'
import { LoadingSpinner } from './Spinner'
import { SubmissionPreviewModal } from './SubmissionPreviewModal'

interface LeadsViewProps {
  keys: AccessKey[]
  onToggleAutoTrack: (key: AccessKey) => void
  onOpenInbox: () => void
}

type LeadsFilterTab = 'all' | 'needs_attention'
type ViewMode = 'list' | 'pipeline'

const STAGES = LEAD_STAGES
const UNTRACKED_PAGE_SIZE = 20

function stageBadgeClass(stage: LeadStage): string {
  switch (stage) {
    case 'new':
      return 'bg-slate-900 text-white'
    case 'contacted':
      return 'bg-slate-100 text-slate-800 border border-slate-200'
    case 'qualified':
      return 'bg-slate-200 text-slate-900'
    case 'won':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200'
    case 'lost':
      return 'bg-slate-100 text-slate-500'
  }
}

function leadToSubmissionPreview(lead: Lead): Submission {
  const fields =
    lead.fields && Object.keys(lead.fields).length > 0
      ? lead.fields
      : {
          ...(lead.name ? { name: lead.name } : {}),
          ...(lead.email ? { email: lead.email } : {}),
          ...(lead.message ? { message: lead.message } : {}),
        }
  return {
    id: lead.submission_id ?? lead.id,
    access_key_id: lead.access_key_id,
    form_label: lead.form_label,
    user_id: lead.user_id,
    subject: lead.subject,
    sender_email: lead.email,
    fields,
    is_spam: false,
    is_read: true,
    ai_intent_tag: lead.ai_intent_tag ?? '',
    ai_reply_draft: lead.ai_reply_draft ?? '',
    source_host: lead.source_host ?? '',
    created_at: lead.submission_created_at ?? lead.created_at,
  }
}

function exportLeadsCSV(leads: Lead[]) {
  if (leads.length === 0) return
  const headers = [
    'Name',
    'Email',
    'Form',
    'Stage',
    'Subject',
    'Next Follow-Up',
    'Notes',
    'Created',
  ]
  const esc = (v: string) => {
    // Neutralize spreadsheet formula injection from attacker-controlled fields.
    const safe = /^[=+\-@\t\r|%]/.test(v) ? `'${v}'` : v
    return `"${safe.replace(/"/g, '""')}"`
  }
  const rows = leads.map((l) => [
    esc(l.name),
    esc(l.email),
    esc(l.form_label),
    esc(l.stage),
    esc(l.subject),
    esc(l.next_follow_up ?? ''),
    esc(l.notes),
    esc(l.created_at),
  ])
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `mailey-leads-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function LeadsView({
  keys,
  onToggleAutoTrack,
  onOpenInbox,
}: LeadsViewProps) {
  const [leads, setLeads] = useState<Lead[]>([])
  const [counts, setCounts] = useState<LeadCounts>({
    all: 0,
    needs_attention: 0,
    new: 0,
    contacted: 0,
    qualified: 0,
    won: 0,
    lost: 0,
  })
  const [loadingLeads, setLoadingLeads] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [showPreview, setShowPreview] = useState(true)
  const [previewFormId, setPreviewFormId] = useState<string>('all')
  const [untracked, setUntracked] = useState<Submission[]>([])
  const [untrackedTotal, setUntrackedTotal] = useState(0)
  const [untrackedHasMore, setUntrackedHasMore] = useState(false)
  const [loadingUntracked, setLoadingUntracked] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [trackingId, setTrackingId] = useState<string | null>(null)
  const [previewSubmission, setPreviewSubmission] = useState<Submission | null>(
    null,
  )
  const [previewCanTrack, setPreviewCanTrack] = useState(true)

  const [filterTab, setFilterTab] = useState<LeadsFilterTab>('all')
  const [stageFilter, setStageFilter] = useState<string>('all')
  const [emailQuery, setEmailQuery] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('list')

  const [activeLead, setActiveLead] = useState<Lead | null>(null)

  const selectedPreviewForm =
    keys.find((k) => k.id === previewFormId) ?? null
  const previewKeyParam = selectedPreviewForm?.id ?? 'all'

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    let cancelled = false
    api
      .listLeads({
        stage: stageFilter,
        filter: filterTab,
        email: emailQuery,
      })
      .then((res) => {
        if (!cancelled) {
          setLeads(res.leads)
          setCounts(res.counts)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load leads.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLeads(false)
      })
    return () => {
      cancelled = true
    }
  }, [stageFilter, filterTab, emailQuery])

  useEffect(() => {
    if (!showPreview) return
    let cancelled = false
    api
      .listUntrackedSubmissions(previewKeyParam, UNTRACKED_PAGE_SIZE, 0)
      .then((res) => {
        if (!cancelled) {
          setUntracked(res.submissions)
          setUntrackedTotal(res.total)
          setUntrackedHasMore(res.has_more)
        }
      })
      .catch(() => {
        // ignore silently
      })
      .finally(() => {
        if (!cancelled) setLoadingUntracked(false)
      })
    return () => {
      cancelled = true
    }
  }, [showPreview, previewKeyParam])

  const loadMoreUntracked = async () => {
    if (loadingMore || !untrackedHasMore) return
    setLoadingMore(true)
    setError(null)
    try {
      const res = await api.listUntrackedSubmissions(
        previewKeyParam,
        UNTRACKED_PAGE_SIZE,
        untracked.length,
      )
      setUntracked((prev) => {
        const seen = new Set(prev.map((s) => s.id))
        return [...prev, ...res.submissions.filter((s) => !seen.has(s.id))]
      })
      setUntrackedTotal(res.total)
      setUntrackedHasMore(res.has_more)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to load more enquiries.',
      )
    } finally {
      setLoadingMore(false)
    }
  }

  const reloadAll = async () => {
    setError(null)
    try {
      const [leadsRes, untrackedRes] = await Promise.all([
        api.listLeads({
          stage: stageFilter,
          filter: filterTab,
          email: emailQuery,
        }),
        api.listUntrackedSubmissions(
          previewKeyParam,
          UNTRACKED_PAGE_SIZE,
          0,
        ),
      ])
      setLeads(leadsRes.leads)
      setCounts(leadsRes.counts)
      setUntracked(untrackedRes.submissions)
      setUntrackedTotal(untrackedRes.total)
      setUntrackedHasMore(untrackedRes.has_more)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to refresh leads.')
    }
  }

  const handleTrackSubmission = async (submission: Submission) => {
    setTrackingId(submission.id)
    setError(null)
    try {
      const res = await api.trackSubmissionAsLead(submission.id)
      setPreviewSubmission(null)
      await reloadAll()
      if (res.lead) {
        setActiveLead(res.lead)
        setNotice(
          `Tracked "${res.lead.name || res.lead.email || 'enquiry'}" as a lead. Add a stage, notes, or follow-up below.`,
        )
      } else {
        setNotice('Enquiry tracked as a lead.')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to track lead.')
    } finally {
      setTrackingId(null)
    }
  }

  const handleInlineStageChange = async (leadId: string, nextStage: LeadStage) => {
    setError(null)
    try {
      await api.updateLead(leadId, { stage: nextStage })
      await reloadAll()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to update lead stage.',
      )
    }
  }

  const openLeadDetail = (lead: Lead) => {
    setError(null)
    setActiveLead(lead)
  }

  const openSubmissionPreview = (submission: Submission) => {
    setPreviewCanTrack(true)
    setPreviewSubmission(submission)
  }

  const openLeadPreview = (lead: Lead) => {
    setPreviewCanTrack(false)
    setPreviewSubmission(leadToSubmissionPreview(lead))
  }

  const handleSaveLeadDetail = async (
    lead: Lead,
    updates: LeadDetailUpdates,
  ): Promise<boolean> => {
    setError(null)
    try {
      await api.updateLead(lead.id, updates)
      await reloadAll()
      setActiveLead(null)
      setNotice('Lead updated.')
      return true
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save lead.')
      return false
    }
  }

  const handleDeleteLead = async (lead: Lead): Promise<boolean> => {
    setError(null)
    try {
      await api.deleteLead(lead.id)
      setActiveLead(null)
      await reloadAll()
      setNotice('Lead deleted. The submission remains in Inbox.')
      return true
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete lead.')
      return false
    }
  }

  return (
    <div className="flex min-h-[calc(100svh-8rem)] w-full flex-col space-y-5">
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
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
            className="text-xs font-semibold text-red-700 hover:text-red-950"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top header & actions bar */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="text-base font-bold tracking-tight text-slate-900">
            Lead management
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Give every enquiry a stage, notes, and a next follow-up date right
            beside the form submission it came from.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={leads.length === 0}
            onClick={() => exportLeadsCSV(leads)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
          >
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" x2="12" y1="15" y2="3" />
            </svg>
            Export
          </button>
          <button
            type="button"
            onClick={() => {
              if (!showPreview) setLoadingUntracked(true)
              setShowPreview((v) => !v)
            }}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            {showPreview ? 'Hide enquiries' : '+ Preview enquiries'}
          </button>
        </div>
      </section>

      {/* Preview your enquiries card */}
      {showPreview && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
          <div className="flex items-start justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">
                Preview your enquiries
              </h3>
              <p className="mt-0.5 max-w-2xl text-xs text-slate-500">
                Non-spam submissions that are not tracked as leads yet. Click
                any enquiry to preview its full contents before tracking, or
                turn on automatic tracking per form.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              Close
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <label
                htmlFor="leads-preview-form"
                className="text-xs font-medium text-slate-600"
              >
                Form
              </label>
              <select
                id="leads-preview-form"
                value={previewKeyParam}
                onChange={(e) => {
                  setLoadingUntracked(true)
                  setPreviewFormId(e.target.value)
                }}
                className="max-w-[65vw] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-900 sm:max-w-xs"
              >
                <option value="all">All forms</option>
                {keys.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>

            {selectedPreviewForm && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={selectedPreviewForm.auto_track_leads}
                  onChange={() => onToggleAutoTrack(selectedPreviewForm)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                Track new enquiries automatically
              </label>
            )}
          </div>

          <div className="mt-4">
            {loadingUntracked ? (
              <p className="text-xs text-slate-400">
                Checking latest enquiries...
              </p>
            ) : untracked.length === 0 ? (
              <p className="text-xs text-slate-500">
                No untracked non-spam enquiries for this filter.{' '}
                <button
                  type="button"
                  onClick={onOpenInbox}
                  className="font-semibold text-slate-800 underline decoration-slate-300 underline-offset-2 hover:text-slate-950"
                >
                  Browse Inbox
                </button>
              </p>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>
                    Showing {untracked.length} of {untrackedTotal} untracked{' '}
                    {untrackedTotal === 1 ? 'enquiry' : 'enquiries'}
                  </span>
                  <span>Newest first</span>
                </div>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {untracked.map((sub) => {
                    const previewText =
                      sub.fields.message ||
                      Object.values(sub.fields).find((v) => v.trim() !== '') ||
                      ''
                    return (
                      <li
                        key={sub.id}
                        className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
                      >
                        <button
                          type="button"
                          onClick={() => openSubmissionPreview(sub)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {sub.fields.name ||
                                sub.sender_email ||
                                'Anonymous'}{' '}
                              {sub.sender_email && (
                                <span className="font-normal text-slate-500">
                                  ({sub.sender_email})
                                </span>
                              )}
                            </p>
                            <span className="ml-auto shrink-0 text-[11px] text-slate-400">
                              {formatShortTime(sub.created_at)}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs font-medium text-slate-700">
                            {sub.subject ||
                              `Submission from ${sub.form_label}`}
                          </p>
                          {previewText && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                              {previewText}
                            </p>
                          )}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              {sub.form_label}
                            </span>
                            {sub.source_host && (
                              <span className="rounded bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                                {sub.source_host}
                              </span>
                            )}
                            {sub.ai_intent_tag && (
                              <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                {sub.ai_intent_tag}
                              </span>
                            )}
                          </div>
                        </button>
                        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:self-center">
                          <button
                            type="button"
                            onClick={() => openSubmissionPreview(sub)}
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:flex-none"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            disabled={trackingId === sub.id}
                            onClick={() => void handleTrackSubmission(sub)}
                            className="flex-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 sm:flex-none"
                          >
                            {trackingId === sub.id
                              ? 'Tracking...'
                              : '+ Track as lead'}
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                {untrackedHasMore && (
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => void loadMoreUntracked()}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      {loadingMore
                        ? 'Loading...'
                        : `Load more (${Math.max(0, untrackedTotal - untracked.length)} remaining)`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* Filter toolbar + List / Pipeline switcher */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Lead view filters"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1"
          >
            <button
              type="button"
              aria-pressed={filterTab === 'all'}
              onClick={() => setFilterTab('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filterTab === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              All leads ({counts.all})
            </button>
            <button
              type="button"
              aria-pressed={filterTab === 'needs_attention'}
              onClick={() => setFilterTab('needs_attention')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filterTab === 'needs_attention'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Needs attention ({counts.needs_attention})
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'list'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'pipeline'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pipeline
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <label htmlFor="leads-stage-filter" className="visually-hidden">
              Filter by stage
            </label>
            <select
              id="leads-stage-filter"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="max-w-[55vw] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-slate-900 sm:max-w-none"
            >
              <option value="all">All stages</option>
              {STAGES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">
              Showing {leads.length} {leads.length === 1 ? 'lead' : 'leads'}
            </span>
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <label htmlFor="leads-email-search" className="visually-hidden">
              Find by email or name
            </label>
            <input
              id="leads-email-search"
              type="search"
              value={emailQuery}
              onChange={(e) => setEmailQuery(e.target.value)}
              placeholder="Find by email or name"
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 sm:w-56 md:w-64"
            />
          </div>
        </div>
      </div>

      {/* Main List or Pipeline view */}
      {loadingLeads ? (
        <div
          role="status"
          aria-busy="true"
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-12 text-xs text-slate-500"
        >
          <LoadingSpinner label="Loading leads" />
          Loading leads...
        </div>
      ) : leads.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <h3 className="text-sm font-bold text-slate-900">
            No tracked leads yet
          </h3>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Track an enquiry from the preview panel above, or enable automatic
            lead tracking on any form to populate your pipeline.
          </p>
        </div>
      ) : viewMode === 'list' ? (
        <>
          {/* Mobile lead cards */}
          <ul className="space-y-3 md:hidden">
            {leads.map((lead) => (
              <li
                key={lead.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => openLeadDetail(lead)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-sm font-semibold text-slate-900 underline-offset-4 hover:underline">
                      {lead.name || lead.email || 'Unnamed lead'}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {lead.email || lead.subject}
                    </span>
                  </button>
                  <select
                    aria-label={`Stage for ${lead.name || lead.email}`}
                    value={lead.stage}
                    onChange={(e) =>
                      void handleInlineStageChange(
                        lead.id,
                        e.target.value as LeadStage,
                      )
                    }
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${stageBadgeClass(lead.stage)}`}
                  >
                    {STAGES.map((s) => (
                      <option
                        key={s.id}
                        value={s.id}
                        className="bg-white text-slate-900"
                      >
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {lead.form_label}
                  </span>
                  {lead.next_follow_up && (
                    <span className="ml-auto font-mono">
                      Follow up {formatShortDate(lead.next_follow_up)}
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => openLeadPreview(lead)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => openLeadDetail(lead)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Details
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {/* Desktop leads table */}
          <div
            role="region"
            aria-label="Leads list"
            tabIndex={0}
            className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs md:block"
          >
          <table className="w-full min-w-[680px] border-collapse text-left">
            <caption className="visually-hidden">
              Tracked leads with form, stage, follow-up date, and actions
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th scope="col" className="py-3 pr-4 pl-5">Lead</th>
                <th scope="col" className="px-4 py-3">Form</th>
                <th scope="col" className="px-4 py-3">Stage</th>
                <th scope="col" className="px-4 py-3">Follow-up</th>
                <th scope="col" className="py-3 pr-5 pl-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {leads.map((lead) => (
                <tr
                  key={lead.id}
                  className="transition hover:bg-slate-50/90"
                >
                  <td className="py-3.5 pr-4 pl-5">
                    <button
                      type="button"
                      onClick={() => openLeadDetail(lead)}
                      className="text-left font-semibold text-slate-900 underline-offset-4 hover:underline"
                    >
                      {lead.name || lead.email || 'Unnamed lead'}
                    </button>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {lead.email || lead.subject}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {lead.form_label}
                    </span>
                  </td>
                  <td
                    className="px-4 py-3.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      aria-label={`Stage for ${lead.name || lead.email}`}
                      value={lead.stage}
                      onChange={(e) =>
                        void handleInlineStageChange(
                          lead.id,
                          e.target.value as LeadStage,
                        )
                      }
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${stageBadgeClass(lead.stage)}`}
                    >
                      {STAGES.map((s) => (
                        <option
                          key={s.id}
                          value={s.id}
                          className="bg-white text-slate-900"
                        >
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    {formatShortDate(lead.next_follow_up)}
                  </td>
                  <td
                    className="py-3.5 pr-5 pl-4 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openLeadPreview(lead)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => openLeadDetail(lead)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Details
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {STAGES.map((stage) => {
            const items = leads.filter((l) => l.stage === stage.id)
            return (
              <div
                key={stage.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    {stage.label}
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    {items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Empty
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {items.map((lead) => (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => openLeadDetail(lead)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-slate-300 hover:bg-slate-100/70"
                      >
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {lead.name || lead.email || 'Unnamed lead'}
                        </p>
                        {lead.email && (
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {lead.email}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
                          <span className="truncate">{lead.form_label}</span>
                          {lead.next_follow_up && (
                            <span className="shrink-0 font-mono">
                              {formatShortDate(lead.next_follow_up)}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <SubmissionPreviewModal
        submission={previewSubmission}
        onClose={() => setPreviewSubmission(null)}
        onTrack={
          previewCanTrack
            ? (sub) => void handleTrackSubmission(sub)
            : undefined
        }
        tracking={
          previewSubmission !== null && trackingId === previewSubmission.id
        }
        onOpenInbox={() => {
          setPreviewSubmission(null)
          onOpenInbox()
        }}
      />

      {/* Lead Detail & Notes Modal */}
      <LeadDetailModal
        lead={activeLead}
        error={activeLead ? error : null}
        onClose={() => setActiveLead(null)}
        onSave={handleSaveLeadDetail}
        onDelete={handleDeleteLead}
      />
    </div>
  )
}
