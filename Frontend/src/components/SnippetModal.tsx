import { useState } from 'react'
import { API_BASE_URL, type AccessKey } from '../lib/api'
import {
  buildFetchSnippet,
  buildHtmlSnippet,
  buildReactSnippet,
} from '../lib/snippets'
import { CodeBlock, type CodeLanguage } from './CodeBlock'
import { ModalDialog } from './ModalDialog'

interface SnippetModalProps {
  accessKey: AccessKey | null
  onClose: () => void
}

type SnippetTab = 'html' | 'react' | 'fetch'

export function SnippetModal({ accessKey, onClose }: SnippetModalProps) {
  const [tab, setTab] = useState<SnippetTab>('html')
  const [copied, setCopied] = useState(false)

  const endpoint = `${API_BASE_URL}/submit`
  const snippetInput = {
    endpoint,
    publicKey: accessKey?.public_key ?? 'ml_live_your_key_here',
    label: accessKey?.label ?? 'Contact',
  }

  const activeCode =
    tab === 'html'
      ? buildHtmlSnippet(snippetInput)
      : tab === 'react'
        ? buildReactSnippet(snippetInput)
        : buildFetchSnippet(snippetInput)

  const codeLanguage: CodeLanguage =
    tab === 'html' ? 'html' : tab === 'react' ? 'tsx' : 'js'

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
      description="Drop this into any static site or React app. No SDK or backend required."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Snippet language"
            className="inline-flex rounded-xl bg-slate-100 p-1"
          >
            {(
              [
                { id: 'html', label: 'HTML Form' },
                { id: 'react', label: 'React' },
                { id: 'fetch', label: 'JavaScript fetch()' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {copied ? 'Copied!' : 'Copy snippet'}
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          <CodeBlock code={activeCode} language={codeLanguage} className="p-4" />
        </div>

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
