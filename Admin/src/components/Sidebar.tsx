import { NAV_ITEMS, type AdminSection } from '../lib/adminNav'
import type { AdminUser } from '../lib/api'
import { MaileyLogo } from './MaileyLogo'
import { NavIcon } from './NavIcon'

interface SidebarProps {
  admin: AdminUser
  activeSection: AdminSection
  onSelect: (section: AdminSection) => void
  onLogout: () => void
  onClose?: () => void
}

export function Sidebar({
  admin,
  activeSection,
  onSelect,
  onLogout,
  onClose,
}: SidebarProps) {
  const displayName = admin.full_name?.trim() || admin.email
  const initial = (displayName.slice(0, 2) || 'MA').toUpperCase()

  return (
    <>
      <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-4">
        <MaileyLogo className="h-8 w-8 shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold tracking-tight text-slate-900">
              Mailey
            </span>
            <span className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              Staff
            </span>
          </div>
          <p className="truncate text-[11px] text-slate-500">Admin console</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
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
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        )}
      </div>

      <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto p-3">
        <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
          Manage
        </p>
        <div className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <NavIcon id={item.id} />
                {item.label}
              </button>
            )
          })}
        </div>
      </nav>

      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900">
                {admin.email}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-700"
                />
                <span className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                  Admin staff
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="shrink-0 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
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
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" x2="9" y1="12" y2="12" />
            </svg>
          </button>
        </div>
      </div>
    </>
  )
}
