import { MaileyLogo } from './MaileyLogo'
import { ModalDialog } from './ModalDialog'

interface WelcomeModalProps {
  open: boolean
  onClose: () => void
  onCreateFirstKey: () => void
}

const tourItems = [
  {
    title: 'Overview',
    description:
      'See active endpoints, monthly submission usage, and your verified recipient inbox at a glance.',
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
        <rect width="7" height="9" x="3" y="3" rx="1" />
        <rect width="7" height="5" x="14" y="3" rx="1" />
        <rect width="7" height="9" x="14" y="12" rx="1" />
        <rect width="7" height="5" x="3" y="16" rx="1" />
      </svg>
    ),
  },
  {
    title: 'Access Keys',
    hasAction: true,
    description:
      'to get your public ml_live_ key. Domain locks, pause controls, and optional AI spam triage all live here.',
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
  {
    title: 'Quickstart',
    description:
      'Grab copy-paste HTML <form> and fetch() snippets pre-filled with your key, plus magic field docs.',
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
        <polyline points="4 17 10 11 4 5" />
        <line x1="12" x2="20" y1="19" y2="19" />
      </svg>
    ),
  },
  {
    title: 'Settings',
    description:
      'Check email verification status, resend your verification link, and review your free-tier limits.',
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
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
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
      description="You're all set. Here's a quick tour of the four sections in your dashboard."
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <MaileyLogo className="h-7 w-7 shrink-0" />
          <p className="text-xs leading-relaxed text-slate-600">
            <strong className="font-semibold text-slate-900">
              Stateless by design:
            </strong>{' '}
            form submissions are formatted and delivered straight to your inbox
            — never stored in a database.
          </p>
        </div>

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
                        create your first access key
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

        <div className="flex items-center justify-between gap-3 pt-2">
          <p className="text-xs text-slate-500">
            Verify your email first to start receiving submissions.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-slate-800"
          >
            Let&apos;s go
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
