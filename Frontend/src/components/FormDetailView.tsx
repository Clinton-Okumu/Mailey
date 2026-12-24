import { useState, type FormEvent } from 'react'
import { API_BASE_URL, api, ApiError, type AccessKey } from '../lib/api'
import { buildFormAgentPrompt } from '../lib/agentPrompt'
import {
  buildCurlSnippet,
  buildFetchSnippet,
  buildHtmlSnippet,
  buildReactSnippet,
} from '../lib/snippets'
import { CodeBlock, type CodeLanguage } from './CodeBlock'
import { ModalDialog } from './ModalDialog'

interface FormDetailViewProps {
  accessKey: AccessKey
  sendingTest: boolean
  onBack: () => void
  onUpdated: (key: AccessKey, notice: string) => void
  onSendTest: (key: AccessKey) => void
  onDelete: (key: AccessKey) => void
  onOpenInbox: () => void
}

type DetailTab = 'setup' | 'settings'
type SnippetLang = 'html' | 'react' | 'fetch' | 'curl'

function parseDomains(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((d) => d.trim())
    .filter(Boolean)
}

function maskKey(key: string): string {
  if (key.length <= 16) return key
  return `${key.slice(0, 12)}••••${key.slice(-4)}`
}

function formatResetDate(lastResetAt: string): string {
  const base = new Date(lastResetAt)
  if (Number.isNaN(base.getTime())) return 'every 30 days'
  const reset = new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000)
  return reset.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function FormDetailView({
  accessKey,
  sendingTest,
  onBack,
  onUpdated,
  onSendTest,
  onDelete,
  onOpenInbox,
}: FormDetailViewProps) {
  const [tab, setTab] = useState<DetailTab>('setup')
  const [lang, setLang] = useState<SnippetLang>('html')
  const [revealed, setRevealed] = useState(false)
  const [copied, setCopied] = useState<
    'url' | 'key' | 'snippet' | 'prompt' | null
  >(null)

  // Settings form state
  const [label, setLabel] = useState(accessKey.label)
  const [domainsText, setDomainsText] = useState(
    accessKey.allowed_domains.join('\n'),
  )
  const [aiEnabled, setAiEnabled] = useState(accessKey.ai_enabled)
  const [autoTrackLeads, setAutoTrackLeads] = useState(
    accessKey.auto_track_leads,
  )
  const [isActive, setIsActive] = useState(accessKey.is_active)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false)
  const [rotating, setRotating] = useState(false)

  const endpoint = `${API_BASE_URL}/submit`
  const snippetInput = {
    endpoint,
    publicKey: accessKey.public_key,
    label: accessKey.label,
  }
  const agentPrompt = buildFormAgentPrompt({ endpoint, accessKey })

  const activeSnippet =
    lang === 'html'
      ? buildHtmlSnippet(snippetInput)
      : lang === 'react'
        ? buildReactSnippet(snippetInput)
        : lang === 'fetch'
          ? buildFetchSnippet(snippetInput)
          : buildCurlSnippet(snippetInput)

  const codeLanguage: CodeLanguage =
    lang === 'html'
      ? 'html'
      : lang === 'react'
        ? 'tsx'
        : lang === 'fetch'
          ? 'js'
          : 'bash'

  const copyText = async (
    value: string,
    field: 'url' | 'key' | 'snippet' | 'prompt',
  ) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(field)
      setTimeout(
        () => setCopied((curr) => (curr === field ? null : curr)),
        1600,
      )
    } catch {
      // clipboard unavailable
    }
  }

  const handleSaveSettings = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = label.trim()
    if (!trimmed) {
      setError('Form name is required.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await api.updateKey(accessKey.id, {
        label: trimmed,
        allowed_domains: parseDomains(domainsText),
        ai_enabled: aiEnabled,
        auto_track_leads: autoTrackLeads,
        is_active: isActive,
      })
      onUpdated(res.key, `Saved settings for "${res.key.label}".`)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to save form settings.',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmRotate = async () => {
    setRotating(true)
    setError(null)
    try {
      const res = await api.rotateKey(accessKey.id)
      setRotateConfirmOpen(false)
      onUpdated(
        res.key,
        `Rotated access key for "${res.key.label}". Update your static site with the new ml_live_ key.`,
      )
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to rotate access key.',
      )
    } finally {
      setRotating(false)
    }
  }

  const pct = Math.min(
    100,
    Math.round(
      (accessKey.monthly_count / Math.max(1, accessKey.monthly_limit)) * 100,
    ),
  )

  return (
    <div className="w-full space-y-6">
      {/* Breadcrumb + header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 font-medium text-slate-600 transition hover:text-slate-950"
            >
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
              Forms
            </button>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-900">
              {accessKey.label}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {accessKey.label}
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                accessKey.is_active
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {accessKey.is_active ? 'Active' : 'Paused'}
            </span>
            {accessKey.ai_enabled && (
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                AI Triage
              </span>
            )}
            {accessKey.auto_track_leads && (
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                Auto-track Leads
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Delivers to{' '}
            <strong className="font-semibold text-slate-800">
              {accessKey.recipient_email}
            </strong>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyText(agentPrompt, 'prompt')}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {copied === 'prompt' ? 'Prompt copied!' : 'Copy AI prompt'}
          </button>
          <button
            type="button"
            onClick={onOpenInbox}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            View in Inbox
          </button>
          <button
            type="button"
            disabled={sendingTest || !accessKey.is_active}
            onClick={() => onSendTest(accessKey)}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 disabled:opacity-50"
          >
            {sendingTest ? 'Sending test...' : 'Send test submission'}
          </button>
        </div>
      </div>

      {/* Underline tabs */}
      <div
        role="group"
        aria-label="Form editor tabs"
        className="flex items-center gap-1 border-b border-slate-200"
      >
        {(
          [
            { id: 'setup', label: 'Setup & snippet' },
            { id: 'settings', label: 'Settings' },
          ] as const
        ).map((item) => {
          const isCurrent = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isCurrent}
              onClick={() => setTab(item.id)}
              className={`relative px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${
                isCurrent
                  ? 'text-slate-900'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.label}
              {isCurrent && (
                <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-slate-900" />
              )}
            </button>
          )
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {tab === 'setup' && (
        <div className="space-y-5">
          {/* Endpoint + Key */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Endpoint URL
                </p>
                <code className="mt-1.5 block truncate font-mono text-xs text-slate-900 sm:text-sm">
                  {endpoint}
                </code>
              </div>
              <button
                type="button"
                onClick={() => copyText(endpoint, 'url')}
                className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copied === 'url' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Public Access Key
                  </p>
                  <button
                    type="button"
                    onClick={() => setRevealed((v) => !v)}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-900"
                  >
                    {revealed ? 'Hide' : 'Reveal'}
                  </button>
                </div>
                <code className="mt-1.5 block truncate font-mono text-xs text-slate-900 sm:text-sm">
                  {revealed
                    ? accessKey.public_key
                    : maskKey(accessKey.public_key)}
                </code>
              </div>
              <button
                type="button"
                onClick={() => copyText(accessKey.public_key, 'key')}
                className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copied === 'key' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {/* 30-day quota bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800">
                30-Day Delivery Quota
              </span>
              <div className="flex items-center gap-3">
                <span className="text-slate-400">
                  Resets {formatResetDate(accessKey.last_reset_at)}
                </span>
                <span className="font-mono font-semibold text-slate-900">
                  {accessKey.monthly_count} / {accessKey.monthly_limit} ({pct}%)
                </span>
              </div>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${
                  pct >= 90 ? 'bg-red-500' : 'bg-slate-900'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {/* Code snippet card */}
          <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 code-surface shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
              <div
                role="group"
                aria-label="Snippet language"
                className="inline-flex items-center gap-1"
              >
                {(
                  [
                    { id: 'html', label: 'HTML Form' },
                    { id: 'react', label: 'React' },
                    { id: 'fetch', label: 'JavaScript fetch()' },
                    { id: 'curl', label: 'cURL' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={lang === item.id}
                    onClick={() => setLang(item.id)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      lang === item.id
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => copyText(activeSnippet, 'snippet')}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
              >
                {copied === 'snippet' ? 'Copied!' : 'Copy snippet'}
              </button>
            </div>
            <CodeBlock code={activeSnippet} language={codeLanguage} className="p-5" />
          </section>

          {/* AI integration prompt */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Let your AI coding agent wire this form
                </h3>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
                  Copies a ready-made prompt with this form&apos;s endpoint,
                  access key, recipient, allowed domains, and behavior
                  settings. Paste it into Cursor, Claude Code, Codex, Gemini
                  CLI, or any assistant and it has everything needed to
                  integrate the form correctly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyText(agentPrompt, 'prompt')}
                className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800"
              >
                {copied === 'prompt' ? 'Prompt copied!' : 'Copy prompt'}
              </button>
            </div>
            <details className="group mt-4">
              <summary className="cursor-pointer text-xs font-semibold text-slate-600 transition select-none hover:text-slate-900">
                Preview prompt
              </summary>
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
                <CodeBlock code={agentPrompt} language="prompt" className="p-4" />
              </div>
            </details>
          </section>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSettings}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-8"
          >
            <div>
              <label
                htmlFor="form-detail-label"
                className="block text-sm font-medium text-slate-800"
              >
                Form name
              </label>
              <input
                id="form-detail-label"
                type="text"
                required
                maxLength={100}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="form-detail-domains"
                className="block text-sm font-medium text-slate-800"
              >
                Allowed domains{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <span className="mt-0.5 mb-1.5 block text-xs text-slate-500">
                One per line or comma-separated (supports wildcards like
                *.example.com). Leave empty to allow any domain.
              </span>
              <textarea
                id="form-detail-domains"
                rows={3}
                spellCheck={false}
                value={domainsText}
                onChange={(e) => setDomainsText(e.target.value)}
                placeholder={'example.com\n*.example.com'}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-slate-900"
              />
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <label className="flex cursor-pointer items-start justify-between gap-4">
                <div>
                  <span className="block text-sm font-medium text-slate-900">
                    AI Spam &amp; Intent Triage
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Strict 1.5s fail-open timeout. Moves spam to the Spam folder
                    without burning quota and generates reply drafts.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={aiEnabled}
                  onChange={(e) => setAiEnabled(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 border-t border-slate-200 pt-3">
                <div>
                  <span className="block text-sm font-medium text-slate-900">
                    Track new enquiries automatically as Leads
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Automatically adds non-spam submissions from this form into
                    your Leads pipeline.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={autoTrackLeads}
                  onChange={(e) => setAutoTrackLeads(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 border-t border-slate-200 pt-3">
                <div>
                  <span className="block text-sm font-medium text-slate-900">
                    Form active
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Uncheck to temporarily pause incoming submissions for this
                    endpoint.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
              </label>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save settings'}
              </button>
            </div>
          </form>

          {/* Danger Zone */}
          <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-4">
            <h3 className="text-sm font-bold text-slate-900">
              Key rotation &amp; danger zone
            </h3>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-900">
                Rotate public access key
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Generate a fresh <code className="font-mono">ml_live_</code> key
                and immediately invalidate the current one.
              </p>
              <button
                type="button"
                onClick={() => setRotateConfirmOpen(true)}
                className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
              >
                Rotate key
              </button>
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
              <p className="text-xs font-semibold text-red-700">Delete form</p>
              <p className="mt-1 text-xs text-slate-600">
                Permanently delete this endpoint and its stored submissions.
              </p>
              <button
                type="button"
                onClick={() => onDelete(accessKey)}
                className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700"
              >
                Delete form
              </button>
            </div>
          </aside>
        </div>
      )}

      <ModalDialog
        open={rotateConfirmOpen}
        onClose={() => setRotateConfirmOpen(false)}
        maxWidthClass="max-w-md"
        title="Rotate access key?"
        description={`The current key (${maskKey(accessKey.public_key)}) will stop working immediately. Any static site using it must be updated with the new key.`}
      >
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setRotateConfirmOpen(false)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={rotating}
            onClick={() => void handleConfirmRotate()}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {rotating ? 'Rotating...' : 'Rotate key'}
          </button>
        </div>
      </ModalDialog>
    </div>
  )
}
