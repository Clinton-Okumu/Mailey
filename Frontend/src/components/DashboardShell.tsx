import { useRef, useState, type ReactNode } from 'react'
import type { User } from '../lib/api'
import { MaileyLogo } from './MaileyLogo'
import { MobileNavDrawer, type MobileNavDrawerHandle } from './MobileNavDrawer'

export type DashboardSection = 'overview' | 'keys' | 'quickstart' | 'settings'

interface NavItem {
  id: DashboardSection
  label: string
  icon: ReactNode
}

const navItems: NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: (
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
        <rect width="7" height="9" x="3" y="3" rx="1" />
        <rect width="7" height="5" x="14" y="3" rx="1" />
        <rect width="7" height="9" x="14" y="12" rx="1" />
        <rect width="7" height="5" x="3" y="16" rx="1" />
      </svg>
    ),
  },
  {
    id: 'keys',
    label: 'Access Keys',
    icon: (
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
        <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
        <path d="m21 2-9.6 9.6" />
        <circle cx="7.5" cy="15.5" r="5.5" />
      </svg>
    ),
  },
  {
    id: 'quickstart',
    label: 'Quickstart',
    icon: (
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
        <polyline points="4 17 10 11 4 5" />
        <line x1="12" x2="20" y1="19" y2="19" />
      </svg>
    ),
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: (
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
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
  },
]

const sectionTitles: Record<DashboardSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Monitor your active form endpoints and monthly delivery quota.',
  },
  keys: {
    title: 'Access Keys',
    subtitle: 'Create, restrict, and manage your ml_live_ public form keys.',
  },
  quickstart: {
    title: 'Quickstart',
    subtitle: 'Copy-paste HTML and JavaScript snippets wired to your live key.',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Account email verification, plan limits, and session controls.',
  },
}

interface DashboardShellProps {
  user: User
  activeSection: DashboardSection
  keyCount: number
  hasActiveKey: boolean
  sendingTest: boolean
  onSelectSection: (section: DashboardSection) => void
  onTestForm: () => void
  onCreateKey: () => void
  onLogout: () => void
  children: ReactNode
}

export function DashboardShell({
  user,
  activeSection,
  keyCount,
  hasActiveKey,
  sendingTest,
  onSelectSection,
  onTestForm,
  onCreateKey,
  onLogout,
  children,
}: DashboardShellProps) {
  const drawerRef = useRef<MobileNavDrawerHandle>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const drawerId = 'mobile-nav-drawer'

  const handleNavClick = (section: DashboardSection) => {
    onSelectSection(section)
    drawerRef.current?.close()
  }

  const sidebarContent = (
    <>
      <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
        <MaileyLogo className="h-8 w-8 shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-tight text-slate-900">
              Mailey
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
              {user.plan}
            </span>
          </div>
          <p className="truncate text-[11px] text-slate-500">Form Backend</p>
        </div>
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 p-3">
        {navItems.map((item) => {
          const active = activeSection === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3">
                {item.icon}
                {item.label}
              </span>
              {item.id === 'keys' && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${
                    active
                      ? 'bg-white/15 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {keyCount}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                user.email_verified ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              title={user.email_verified ? 'Verified' : 'Unverified'}
            />
            <p className="truncate text-xs font-medium text-slate-800">
              {user.email}
            </p>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {user.email_verified ? 'Email verified' : 'Verification pending'}
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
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
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" x2="9" y1="12" y2="12" />
            </svg>
            Sign out
          </button>
        </div>
      </div>
    </>
  )

  const headerInfo = sectionTitles[activeSection]

  return (
    <div className="flex min-h-screen w-full bg-slate-50">
      {/* Desktop persistent sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        {sidebarContent}
      </aside>

      {/* Mobile / tablet swipeable top-layer navigation drawer */}
      <MobileNavDrawer
        id={drawerId}
        ref={drawerRef}
        onOpenChange={setDrawerOpen}
      >
        {sidebarContent}
      </MobileNavDrawer>

      {/* Main viewport column: sticky topbar + full-width page content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => drawerRef.current?.open()}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 lg:hidden"
            >
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                {headerInfo.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {headerInfo.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {!user.email_verified && (
              <button
                type="button"
                onClick={() => onSelectSection('settings')}
                className="hidden items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 transition hover:bg-amber-100 sm:inline-flex"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Unverified
              </button>
            )}

            {hasActiveKey && (
              <button
                type="button"
                disabled={sendingTest}
                onClick={onTestForm}
                className="hidden items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 sm:inline-flex"
              >
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-slate-700"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10 2v7.31" />
                  <path d="M14 9.3V1.99" />
                  <path d="M8.5 2h7" />
                  <path d="M14 9.3a6.5 6.5 0 1 1-4 0" />
                </svg>
                {sendingTest ? 'Testing...' : 'Test form'}
              </button>
            )}

            <button
              type="button"
              onClick={onCreateKey}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 sm:text-sm"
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
                <path d="M5 12h14" />
                <path d="M12 5v14" />
              </svg>
              <span className="hidden sm:inline">New Access Key</span>
              <span className="sm:hidden">New Key</span>
            </button>
          </div>
        </header>

        <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  )
}
