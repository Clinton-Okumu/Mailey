import { useState } from 'react'
import { API_BASE_URL, type AccessKey } from '../lib/api'
import {
  buildCurlSnippet,
  buildFetchSnippet,
  buildHtmlSnippet,
  buildReactSnippet,
} from '../lib/snippets'
import { CodeBlock, type CodeLanguage } from './CodeBlock'

interface DocsViewProps {
  keys: AccessKey[]
  onOpenForms: () => void
}

type CodeTab = 'html' | 'react' | 'fetch' | 'curl'

export function DocsView({ keys, onOpenForms }: DocsViewProps) {
  const [selectedKeyId, setSelectedKeyId] = useState('')
  const [codeTab, setCodeTab] = useState<CodeTab>('html')
  const [copied, setCopied] = useState(false)

  const selectedKey =
    keys.find((k) => k.id === selectedKeyId) ??
    keys.find((k) => k.is_active) ??
    keys[0] ??
    null

  const pubKey = selectedKey?.public_key ?? 'ml_live_your_public_key'
  const endpoint = `${API_BASE_URL}/submit`
  const snippetInput = {
    endpoint,
    publicKey: pubKey,
    label: selectedKey?.label ?? 'Contact',
  }

  const activeSnippet =
    codeTab === 'html'
      ? buildHtmlSnippet(snippetInput)
      : codeTab === 'react'
        ? buildReactSnippet(snippetInput)
        : codeTab === 'fetch'
          ? buildFetchSnippet(snippetInput)
          : buildCurlSnippet(snippetInput)

  const codeLanguage: CodeLanguage =
    codeTab === 'html'
      ? 'html'
      : codeTab === 'react'
        ? 'tsx'
        : codeTab === 'fetch'
          ? 'js'
          : 'bash'

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div className="w-full space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Documentation
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Connect any static website, React/Astro app, or plain HTML form to
            Mailey in under two minutes.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {keys.length > 0 && (
            <select
              aria-label="Select form key for documentation examples"
              value={selectedKey?.id ?? ''}
              onChange={(e) => setSelectedKeyId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
            >
              {keys.map((k) => (
                <option key={k.id} value={k.id}>
                  Examples for: {k.label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={onOpenForms}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Manage forms
          </button>
        </div>
      </div>

      {/* 1. Quickstart */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">1. Quickstart</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Send a <code className="font-mono">POST</code> request to{' '}
            <code className="font-mono">{endpoint}</code> with your public{' '}
            <code className="font-mono">accessKey</code>. Mailey accepts{' '}
            <code className="font-mono">application/x-www-form-urlencoded</code>,{' '}
            <code className="font-mono">multipart/form-data</code>, and{' '}
            <code className="font-mono">application/json</code> up to 128 KB.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-2xs lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
            <div
              role="tablist"
              aria-label="Documentation code format"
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
                  role="tab"
                  aria-selected={codeTab === item.id}
                  onClick={() => setCodeTab(item.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    codeTab === item.id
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
              onClick={() => void copySnippet()}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <CodeBlock code={activeSnippet} language={codeLanguage} className="p-5" />
        </div>
      </section>

      {/* 2. Reserved Magic Fields */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">
            2. Reserved magic fields
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Special field names are automatically parsed by Mailey and excluded
            from the rendered email table. All other fields are HTML-escaped and
            included alphabetically.
          </p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-8">
          <table className="w-full min-w-[500px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pr-4 pl-5">Field</th>
                <th className="px-4 py-3">Required</th>
                <th className="py-3 pr-5 pl-4">Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {[
                [
                  'accessKey',
                  'Yes',
                  'Your public ml_live_... key identifying the target form.',
                ],
                [
                  'subject',
                  'No',
                  'Customizes the email subject line (defaults to "New submission from <Form>").',
                ],
                [
                  'redirectTo',
                  'No',
                  'Valid http(s):// URL for 302 redirect on browser form submits. Must match allowed_domains when domain lock is enabled.',
                ],
                [
                  'replyTo / email',
                  'No',
                  'Validated single email address used as the outbound Reply-To header so you can reply directly from your inbox.',
                ],
                [
                  'honeypot / _gotcha',
                  'No',
                  'Hidden anti-spam trap. If non-empty, Mailey silently returns 200 OK without sending email or burning quota.',
                ],
              ].map(([field, req, desc]) => (
                <tr key={field}>
                  <td className="py-3 pr-4 pl-5 font-mono font-semibold text-slate-900">
                    {field}
                  </td>
                  <td className="px-4 py-3">{req}</td>
                  <td className="py-3 pr-5 pl-4 leading-relaxed text-slate-600">
                    {desc}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Security, Domain Locking & AI Triage */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">
            3. Security &amp; AI triage
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Built-in protections that keep your inbox clean and your free-tier
            quota safe.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h4 className="text-xs font-bold text-slate-900">Domain locking</h4>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Add domains (like <code className="font-mono">example.com</code>{' '}
              or <code className="font-mono">*.example.com</code>) in a form&apos;s
              Settings to reject submissions from unknown{' '}
              <code className="font-mono">Origin</code> /{' '}
              <code className="font-mono">Referer</code> hosts and prevent open
              redirects via <code className="font-mono">redirectTo</code>.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h4 className="text-xs font-bold text-slate-900">
              Fail-open AI triage
            </h4>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Opt-in per form. Runs inside a strict{' '}
              <code className="font-mono">1.5s</code> timeout: spam is moved to
              your Spam folder without burning quota, legitimate leads receive
              intent tags and a <code className="font-mono">mailto:</code> reply
              draft, and any timeout falls back cleanly to standard delivery.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Response Codes */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">
            4. HTTP responses
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Send <code className="font-mono">Accept: application/json</code> for
            JSON responses. Browser form posts without that header receive a
            302 redirect (to <code className="font-mono">redirectTo</code> or{' '}
            <code className="font-mono">/success</code>) or a clean HTML error
            page.
          </p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-8">
          <table className="w-full min-w-[460px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pr-4 pl-5">Status</th>
                <th className="py-3 pr-5 pl-4">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {[
                ['200 / 302', 'Submission accepted and dispatched (or silently dropped by honeypot).'],
                ['400', 'Malformed payload, missing accessKey, or invalid redirectTo URL.'],
                ['401', 'Unknown accessKey.'],
                ['403', 'Form paused, owner email unverified, or Origin blocked by allowed_domains.'],
                ['413', 'Request body exceeds the 128 KB limit.'],
                ['429', 'IP/key rate limit exceeded or 30-day monthly quota reached.'],
                ['502', 'Transient mail provider error (quota slot is rolled back automatically).'],
              ].map(([code, meaning]) => (
                <tr key={code}>
                  <td className="py-3 pr-4 pl-5 font-mono font-semibold text-slate-900">
                    {code}
                  </td>
                  <td className="py-3 pr-5 pl-4 text-slate-600">{meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
