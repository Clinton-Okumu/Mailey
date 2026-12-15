import { useState } from 'react'
import { API_BASE_URL, type AccessKey } from '../lib/api'
import { ModalDialog } from './ModalDialog'

interface SnippetModalProps {
  accessKey: AccessKey | null
  onClose: () => void
}

type SnippetTab = 'html' | 'fetch'

export function SnippetModal({ accessKey, onClose }: SnippetModalProps) {
  const [tab, setTab] = useState<SnippetTab>('html')
  const [copied, setCopied] = useState(false)

  const endpoint = `${API_BASE_URL}/submit`
  const pubKey = accessKey?.public_key ?? 'ml_live_your_key_here'

  const htmlSnippet = `<form action="${endpoint}" method="POST">
  <input type="hidden" name="accessKey" value="${pubKey}" />
  <!-- Honeypot anti-spam field -->
  <input type="text" name="_gotcha" style="display:none" tabindex="-1" autocomplete="off" />

  <label>
    Name
    <input type="text" name="name" required />
  </label>

  <label>
    Email
    <input type="email" name="email" required />
  </label>

  <label>
    Message
    <textarea name="message" required></textarea>
  </label>

  <button type="submit">Send Message</button>
</form>`

  const fetchSnippet = `const res = await fetch("${endpoint}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
  body: JSON.stringify({
    accessKey: "${pubKey}",
    subject: "New inquiry from website",
    name: "Jane Doe",
    email: "jane@example.com",
    message: "Hello! Interested in working together.",
  }),
});

const data = await res.json();
if (data.success) {
  console.log("Submitted!");
}`

  const activeCode = tab === 'html' ? htmlSnippet : fetchSnippet

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <ModalDialog
      open={accessKey !== null}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title={accessKey ? `Integrate "${accessKey.label}"` : 'Integration Snippet'}
      description="Drop this into any static site. No SDK or backend required."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Snippet language"
            className="inline-flex rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'html'}
              onClick={() => setTab('html')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === 'html'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              HTML Form
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'fetch'}
              onClick={() => setTab('fetch')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === 'fetch'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              JavaScript fetch()
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {copied ? 'Copied!' : 'Copy snippet'}
          </button>
        </div>

        <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-slate-100">
          <code>{activeCode}</code>
        </pre>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <strong>Magic fields:</strong>{' '}
          <code className="rounded bg-slate-200/70 px-1 py-0.5 text-slate-800">
            subject
          </code>
          ,{' '}
          <code className="rounded bg-slate-200/70 px-1 py-0.5 text-slate-800">
            redirectTo
          </code>
          ,{' '}
          <code className="rounded bg-slate-200/70 px-1 py-0.5 text-slate-800">
            replyTo
          </code>
          , and{' '}
          <code className="rounded bg-slate-200/70 px-1 py-0.5 text-slate-800">
            _gotcha
          </code>{' '}
          are automatically processed and excluded from the email body.
        </div>
      </div>
    </ModalDialog>
  )
}
