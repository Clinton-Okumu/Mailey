import { useState } from 'react'
import { API_BASE_URL, type AccessKey } from '../lib/api'
import { buildFormAgentPrompt } from '../lib/agentPrompt'
import { buildHtmlSnippet, buildReactSnippet } from '../lib/snippets'
import { CodeBlock } from './CodeBlock'

interface EndpointReadyCardProps {
  accessKey: AccessKey
  sendingTest: boolean
  onSendTest: (key: AccessKey) => void
  onOpenSettings: (key: AccessKey) => void
  onOpenGuide: () => void
  onDismiss: () => void
}

function maskPublicKey(key: string): string {
  if (key.length <= 16) return key
  return `${key.slice(0, 12)}••••${key.slice(-4)}`
}

export function EndpointReadyCard({
  accessKey,
  sendingTest,
  onSendTest,
  onOpenSettings,
  onOpenGuide,
  onDismiss,
}: EndpointReadyCardProps) {
  const [revealed, setRevealed] = useState(false)
  const [snippetTab, setSnippetTab] = useState<'html' | 'react'>('html')
  const [copiedField, setCopiedField] = useState<
    'url' | 'key' | 'snippet' | 'prompt' | null
  >(null)

  const endpoint = `${API_BASE_URL}/submit`
  const snippetInput = {
    endpoint,
    publicKey: accessKey.public_key,
    label: accessKey.label,
  }
  const agentPrompt = buildFormAgentPrompt({ endpoint, accessKey })
  const snippetText =
    snippetTab === 'html'
      ? buildHtmlSnippet(snippetInput)
      : buildReactSnippet(snippetInput)

  const copyValue = async (
    value: string,
    field: 'url' | 'key' | 'snippet' | 'prompt',
  ) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(field)
      setTimeout(
        () => setCopiedField((curr) => (curr === field ? null : curr)),
        1800,
      )
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <section
      aria-labelledby="endpoint-ready-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Endpoint ready
          </div>
          <h2
            id="endpoint-ready-heading"
            className="mt-1.5 text-lg font-bold tracking-tight text-slate-900 sm:text-xl"
          >
            We made you a form to start with.
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
            It&apos;s called{' '}
            <strong className="font-semibold text-slate-900">
              {accessKey.label}
            </strong>{' '}
            and it delivers to{' '}
            <strong className="font-semibold text-slate-900">
              {accessKey.recipient_email}
            </strong>
            . Drop the lines below into any HTML page and your first submission
            lands in your inbox in seconds.
          </p>
          <button
            type="button"
            onClick={() => onOpenSettings(accessKey)}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 transition hover:text-slate-950 hover:decoration-slate-900"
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
              <path d="M12 20h9" />
              <path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z" />
            </svg>
            Rename or change settings
          </button>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss starter guide"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>

      {/* Endpoint URL + Access Key strip */}
      <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Endpoint URL
            </p>
            <code className="mt-1 block truncate font-mono text-xs text-slate-900 sm:text-sm">
              {endpoint}
            </code>
          </div>
          <button
            type="button"
            onClick={() => copyValue(endpoint, 'url')}
            className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-100"
          >
            {copiedField === 'url' ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Access Key
              </p>
              <button
                type="button"
                onClick={() => setRevealed((v) => !v)}
                className="text-[11px] font-medium text-slate-500 transition hover:text-slate-900"
              >
                {revealed ? 'Hide' : 'Reveal'}
              </button>
            </div>
            <code className="mt-1 block truncate font-mono text-xs text-slate-900 sm:text-sm">
              {revealed
                ? accessKey.public_key
                : maskPublicKey(accessKey.public_key)}
            </code>
          </div>
          <button
            type="button"
            onClick={() => copyValue(accessKey.public_key, 'key')}
            className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-100"
          >
            {copiedField === 'key' ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {/* Dark code snippet panel */}
      <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 px-4 py-2.5">
          <div
            role="group"
            aria-label="Starter snippet format"
            className="inline-flex items-center gap-1"
          >
            <button
              type="button"
              aria-pressed={snippetTab === 'html'}
              onClick={() => setSnippetTab('html')}
              className={`rounded-lg px-2.5 py-1 font-mono text-xs transition ${
                snippetTab === 'html'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              contact-form.html
            </button>
            <button
              type="button"
              aria-pressed={snippetTab === 'react'}
              onClick={() => setSnippetTab('react')}
              className={`rounded-lg px-2.5 py-1 font-mono text-xs transition ${
                snippetTab === 'react'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              ContactForm.tsx
            </button>
          </div>
          <button
            type="button"
            onClick={() => copyValue(snippetText, 'snippet')}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
          >
            {copiedField === 'snippet' ? 'Copied!' : 'Copy snippet'}
          </button>
        </div>
        <CodeBlock
          code={snippetText}
          language={snippetTab === 'html' ? 'html' : 'tsx'}
        />
      </div>

      {/* Action bar */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={sendingTest}
          onClick={() => onSendTest(accessKey)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
        >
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
            <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
          </svg>
          {sendingTest ? 'Sending test...' : 'Send a test submission'}
        </button>

        <button
          type="button"
          onClick={() => onOpenSettings(accessKey)}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
        >
          Open form settings
        </button>

        <button
          type="button"
          onClick={() => void copyValue(agentPrompt, 'prompt')}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
        >
          {copiedField === 'prompt' ? 'Prompt copied!' : 'Copy AI prompt'}
        </button>

        <button
          type="button"
          onClick={onOpenGuide}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
        >
          Read the 2-min guide
        </button>
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Tip: &ldquo;Copy AI prompt&rdquo; copies this form&apos;s endpoint, key,
        and settings into one prompt for Cursor, Claude Code, or any coding
        agent. &ldquo;Send a test submission&rdquo; posts a real test email to
        your endpoint and skips your inbox.
      </p>
    </section>
  )
}
