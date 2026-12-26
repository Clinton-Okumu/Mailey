import { useRef, useState, type KeyboardEvent } from 'react'
import type { AccessKey } from '../lib/api'
import type { DashboardSection } from './DashboardShell'
import { ModalDialog } from './ModalDialog'

interface QuickFindModalProps {
  open: boolean
  keys: AccessKey[]
  onClose: () => void
  onNavigate: (section: DashboardSection) => void
  onCreateForm: () => void
  onOpenSnippet: (key: AccessKey) => void
}

const sectionCommands: { id: DashboardSection; label: string; hint: string }[] = [
  { id: 'inbox', label: 'Go to Inbox', hint: 'Endpoint status & delivery overview' },
  { id: 'leads', label: 'Go to Leads', hint: 'AI spam & lead triage toggles' },
  { id: 'forms', label: 'Go to Forms', hint: 'Manage ml_live_ access keys' },
  { id: 'workspace', label: 'Go to Workspace', hint: 'Allowed domains & quota capacity' },
  { id: 'account', label: 'Go to Account', hint: 'Profile, security & data export' },
  { id: 'agent-access', label: 'Go to Agent access', hint: 'AI coding agent /llms.txt setup' },
  { id: 'whats-new', label: "Go to What's new", hint: 'Recent releases & roadmap' },
  { id: 'docs', label: 'Go to Docs', hint: 'HTML setup, magic fields & API codes' },
]

export function QuickFindModal({
  open,
  keys,
  onClose,
  onNavigate,
  onCreateForm,
  onOpenSnippet,
}: QuickFindModalProps) {
  const [query, setQuery] = useState('')
  const resultsRef = useRef<HTMLDivElement>(null)
  const q = query.trim().toLowerCase()
  const showCreate = !q || 'create new form access key'.includes(q)

  const matchingSections = sectionCommands.filter(
    (s) =>
      !q ||
      s.label.toLowerCase().includes(q) ||
      s.hint.toLowerCase().includes(q),
  )

  const matchingKeys = keys.filter(
    (k) =>
      !q ||
      k.label.toLowerCase().includes(q) ||
      k.public_key.toLowerCase().includes(q),
  )

  const closeAndReset = () => {
    setQuery('')
    onClose()
  }

  const moveResultFocus = (direction: 1 | -1, startFromEdge = false) => {
    const buttons = Array.from(
      resultsRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [],
    )
    if (buttons.length === 0) return
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (currentIndex === -1) {
      buttons[startFromEdge && direction === -1 ? buttons.length - 1 : 0].focus()
      return
    }
    const nextIndex = (currentIndex + direction + buttons.length) % buttons.length
    buttons[nextIndex].focus()
  }

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      moveResultFocus(1, true)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      moveResultFocus(-1, true)
    }
  }

  const handleResultsKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      moveResultFocus(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      moveResultFocus(-1)
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={closeAndReset}
      maxWidthClass="max-w-lg"
      title="Quick find"
      description="Jump to any section, form snippet, or action."
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="quick-find-input" className="visually-hidden">
            Search pages or forms
          </label>
          <input
            id="quick-find-input"
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search pages or forms..."
            className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900"
          />
        </div>

        <div
          ref={resultsRef}
          onKeyDown={handleResultsKeyDown}
          className="max-h-[55dvh] space-y-4 overflow-y-auto pr-1 sm:max-h-72"
        >
          {showCreate && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Actions
              </p>
              <button
                type="button"
                onClick={() => {
                  closeAndReset()
                  onCreateForm()
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-800 transition hover:bg-slate-100"
              >
                <span>+ Create a new form access key</span>
                <span className="text-xs text-slate-400">Action</span>
              </button>
            </div>
          )}

          {matchingSections.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Sections
              </p>
              <div className="space-y-0.5">
                {matchingSections.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      closeAndReset()
                      onNavigate(item.id)
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-100"
                  >
                    <span className="truncate text-sm font-medium text-slate-900">
                      {item.label}
                    </span>
                    <span className="hidden shrink-0 text-xs text-slate-500 sm:inline">
                      {item.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingKeys.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Forms
              </p>
              <div className="space-y-0.5">
                {matchingKeys.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      closeAndReset()
                      onOpenSnippet(k)
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-slate-100"
                  >
                    <span className="truncate text-sm font-medium text-slate-900">
                      {k.label}
                    </span>
                    <code className="shrink-0 font-mono text-xs text-slate-500">
                      {k.public_key.slice(0, 14)}...
                    </code>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!showCreate && matchingSections.length === 0 && matchingKeys.length === 0 && (
            <p role="status" className="px-3 py-6 text-center text-sm text-slate-500">
              No results for “{query.trim()}”.
            </p>
          )}
        </div>
      </div>
    </ModalDialog>
  )
}
