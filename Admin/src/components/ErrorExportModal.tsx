import { useState } from 'react'
import type { ErrorReport } from '../lib/api'
import { ModalDialog } from './ModalDialog'
import { Icon } from './Icon'

interface ErrorExportModalProps {
  title: string
  errors: ErrorReport[]
  onClose: () => void
}

/** Builds an AI-friendly Markdown report of the given tracked errors. */
function buildAiMarkdown(errors: ErrorReport[]): string {
  const lines: string[] = [
    '# Mailey error tracking export',
    '',
    `Exported: ${new Date().toISOString()}`,
    `Errors: ${errors.length}`,
    '',
  ]
  errors.forEach((err, index) => {
    lines.push(`## ${index + 1}. ${err.title}`)
    lines.push(`- Priority: ${err.priority}`)
    lines.push(`- Status: ${err.status}`)
    lines.push(`- Created: ${err.created_at}`)
    lines.push(`- Updated: ${err.updated_at}`)
    lines.push('')
    lines.push(err.description ? err.description : '_No description provided._')
    lines.push('')
  })
  return lines.join('\n')
}

function exportFilename(): string {
  return `mailey-errors-${new Date().toISOString().slice(0, 10)}.md`
}

export function ErrorExportModal({
  title,
  errors,
  onClose,
}: ErrorExportModalProps) {
  const [markdown] = useState(() => buildAiMarkdown(errors))
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  const handleCopy = async () => {
    setCopyError(null)
    try {
      await navigator.clipboard.writeText(markdown)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyError(
        'Clipboard is unavailable in this browser. Select the text above and copy it manually.',
      )
    }
  }

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportFilename()
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <ModalDialog
      open
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title={title}
      description="AI-ready Markdown export of the selected tracked errors."
    >
      <div className="space-y-4">
        {errors.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
            No errors matched this export.
          </p>
        ) : (
          <pre className="max-h-80 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
            {markdown}
          </pre>
        )}

        {copyError && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {copyError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Icon name="x" className="h-4 w-4" />
            Close
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={errors.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Icon name="download" className="h-4 w-4" />
            Download .md
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={errors.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            <Icon name={copied ? 'check' : 'copy'} className="h-4 w-4" />
            {copied ? 'Copied!' : 'Copy for AI'}
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
