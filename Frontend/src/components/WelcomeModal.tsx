import { ModalDialog } from './ModalDialog'

interface WelcomeModalProps {
  open: boolean
  onClose: () => void
  onCreateFirstKey: () => void
}

const tourItems = [
  {
    title: 'Inbox',
    description:
      'Your stateless delivery hub. Test your starter endpoint and monitor monthly submissions routed straight to your email.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
        <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      </svg>
    ),
  },
  {
    title: 'Forms',
    hasAction: true,
    description:
      'to get your ml_live_ key. Domain locks, pause toggles, HTML snippets, and AI spam triage all live per form.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect width="7" height="7" x="3" y="3" rx="1" />
        <rect width="7" height="7" x="14" y="3" rx="1" />
        <rect width="7" height="7" x="14" y="14" rx="1" />
        <rect width="7" height="7" x="3" y="14" rx="1" />
      </svg>
    ),
  },
  {
    title: 'Leads & Workspace',
    description:
      'Enable fail-open AI lead tagging with mailto: reply drafts, review allowed domains, and track monthly capacity.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    title: 'Account',
    description:
      'Check email verification status, resend your verification link, and manage your session.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="10" r="3" />
        <path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662" />
      </svg>
    ),
  },
  {
    title: 'Agent access',
    description:
      'Connect Cursor, Claude Code, Windsurf, or Gemini CLI with Mailey’s /llms.txt integration prompt.',
    icon: (
      <svg
        aria-hidden="true"
        className="h-4 w-4 text-slate-900"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
        <path d="m21 2-9.6 9.6" />
        <circle cx="7.5" cy="15.5" r="5.5" />
      </svg>
    ),
  },
]

export function WelcomeModal({
  open,
  onClose,
  onCreateFirstKey,
}: WelcomeModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title="Welcome to Mailey"
      description="You're all set. Here's a quick tour of the sections in Mailey."
    >
      <div className="space-y-3">
        <ul className="space-y-2.5">
          {tourItems.map((item) => (
            <li
              key={item.title}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-slate-100/80">
                {item.icon}
              </div>
              <div className="min-w-0 text-xs leading-relaxed text-slate-600">
                <p className="font-semibold text-slate-900">{item.title}</p>
                <p className="mt-0.5">
                  {item.hasAction ? (
                    <>
                      Start here &mdash;{' '}
                      <button
                        type="button"
                        onClick={onCreateFirstKey}
                        className="font-semibold text-slate-900 underline decoration-slate-400 underline-offset-2 hover:decoration-slate-900"
                      >
                        create a new form
                      </button>{' '}
                      {item.description}
                    </>
                  ) : (
                    item.description
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          Press{' '}
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
            ⌘ K
          </kbd>{' '}
          /{' '}
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
            Ctrl K
          </kbd>{' '}
          anywhere to jump straight to any form, setting, or page.
        </div>

        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-slate-800"
          >
            Let&apos;s go
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
