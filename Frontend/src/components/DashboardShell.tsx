import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import type { User } from '../lib/api'
import { dashboardSectionHref } from '../lib/dashboardNav'
import { SITE_URL } from '../lib/site'
import { MaileyLogo } from './MaileyLogo'
import { MobileNavDrawer, type MobileNavDrawerHandle } from './MobileNavDrawer'
import { ThemeToggle } from './ThemeToggle'

export type DashboardSection =
  | 'inbox'
  | 'leads'
  | 'forms'
  | 'workspace'
  | 'account'
  | 'agent-access'
  | 'whats-new'
  | 'docs'

interface NavItem {
  id: DashboardSection
  label: string
  icon: ReactNode
}

const navItems: NavItem[] = [
  {
    id: 'inbox',
    label: 'Inbox',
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
        <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
        <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      </svg>
    ),
  },
  {
    id: 'leads',
    label: 'Leads',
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
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    id: 'forms',
    label: 'Forms',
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
        <rect width="7" height="7" x="3" y="3" rx="1" />
        <rect width="7" height="7" x="14" y="3" rx="1" />
        <rect width="7" height="7" x="14" y="14" rx="1" />
        <rect width="7" height="7" x="3" y="14" rx="1" />
      </svg>
    ),
  },
  {
    id: 'workspace',
    label: 'Workspace',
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
        <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
        <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
        <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
        <path d="M10 6h4" />
        <path d="M10 10h4" />
        <path d="M10 14h4" />
        <path d="M10 18h4" />
      </svg>
    ),
  },
  {
    id: 'account',
    label: 'Account',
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
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="10" r="3" />
        <path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662" />
      </svg>
    ),
  },
  {
    id: 'agent-access',
    label: 'Agent access',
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
]

const sectionTitles: Record<
  DashboardSection,
  { title: string; subtitle: string }
> = {
  inbox: {
    title: 'Inbox',
    subtitle: 'A calm, clutter-free view of every submission.',
  },
  leads: {
    title: 'Leads',
    subtitle: 'Turn conversations into your next customer.',
  },
  forms: {
    title: 'Forms',
    subtitle: 'Your endpoints, keys, and domains — all in one place.',
  },
  workspace: {
    title: 'Workspace',
    subtitle: 'Domains, quota, and plan at a glance.',
  },
  account: {
    title: 'Account',
    subtitle: 'Profile, security, and the inbox you send to.',
  },
  'agent-access': {
    title: 'Agent access',
    subtitle: 'Let your coding agent set Mailey up for you.',
  },
  'whats-new': {
    title: "What's new",
    subtitle: "Fresh updates and what we're shipping next.",
  },
  docs: {
    title: 'Docs',
    subtitle: 'Everything you need to ship your first form.',
  },
}

interface DashboardShellProps {
  user: User
  activeSection: DashboardSection
  keyCount: number
  hasActiveKey: boolean
  sendingTest: boolean
  flush?: boolean
  onSelectSection: (section: DashboardSection) => void
  onOpenQuickFind: () => void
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
  flush = false,
  onSelectSection,
  onOpenQuickFind,
  onTestForm,
  onCreateKey,
  onLogout,
  children,
}: DashboardShellProps) {
  const drawerRef = useRef<MobileNavDrawerHandle>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const drawerId = 'mobile-nav-drawer'
  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)

  useEffect(() => {
    document.title = `${sectionTitles[activeSection].title} — Mailey`
  }, [activeSection])

  const handleNavClick = (section: DashboardSection) => {
    onSelectSection(section)
    drawerRef.current?.close()
  }

  const handleNavLinkClick = (
    e: ReactMouseEvent<HTMLAnchorElement>,
    section: DashboardSection,
  ) => {
    // Preserve modified clicks (new tab/window) and only handle plain clicks in-app.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    handleNavClick(section)
  }

  const accountTypeLabel =
    user.account_type === 'organization' ? 'Organization' : 'Personal'
  const displayName = user.full_name?.trim() || user.email.split('@')[0] || 'Mailey'
  const userInitial = (displayName.slice(0, 2) || 'M').toUpperCase()

  const sidebarContent = (
    <>
      <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-4">
        <MaileyLogo className="h-8 w-8 shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold tracking-tight text-slate-900">
              Mailey
            </span>
          </div>
          <p className="truncate text-[11px] text-slate-500">
            {accountTypeLabel}
          </p>
        </div>
      </div>

      {/* Quick find trigger */}
      <div className="px-3 pt-3">
        <button
          type="button"
          onClick={() => {
            drawerRef.current?.close()
            onOpenQuickFind()
          }}
          className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 transition hover:border-slate-300 hover:bg-slate-100/70 hover:text-slate-800"
        >
          <span className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            Quick find
          </span>
          <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
            {isMac ? '⌘K' : 'Ctrl K'}
          </kbd>
        </button>
      </div>

      {/* Primary 6 endpoints */}
      <nav aria-label="Dashboard navigation" className="flex-1 space-y-0.5 p-3">
        {navItems.map((item) => {
          const active = activeSection === item.id
          return (
            <a
              key={item.id}
              href={dashboardSectionHref(item.id)}
              onClick={(e) => handleNavLinkClick(e, item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.id === 'forms' && (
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
            </a>
          )
        })}
      </nav>

      {/* Bottom utility links */}
      <div className="space-y-0.5 border-t border-slate-200 px-3 py-2.5">
        <a
          href={dashboardSectionHref('whats-new')}
          onClick={(e) => handleNavLinkClick(e, 'whats-new')}
          aria-current={activeSection === 'whats-new' ? 'page' : undefined}
          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            activeSection === 'whats-new'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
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
            <path d="m3 11 18-5v12L3 14v-3z" />
            <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
          </svg>
          What&apos;s new
        </a>
        <a
          href={dashboardSectionHref('docs')}
          onClick={(e) => handleNavLinkClick(e, 'docs')}
          aria-current={activeSection === 'docs' ? 'page' : undefined}
          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            activeSection === 'docs'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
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
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
          </svg>
          Docs
        </a>
        <ThemeToggle />
        <a
          href={`${SITE_URL}/contact`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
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
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          Feedback
        </a>
      </div>

      {/* Bottom user footer */}
      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              {userInitial}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900">
                {user.email}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    user.email_verified ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  {user.plan} plan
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
        <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-xs sm:gap-4 sm:px-6 lg:px-8">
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
              <div className="flex items-baseline gap-2.5">
                <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  {headerInfo.title}
                </h1>
                <p className="hidden truncate text-xs text-slate-500 md:block">
                  {headerInfo.subtitle}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!user.email_verified && (
              <button
                type="button"
                onClick={() => onSelectSection('account')}
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 sm:inline-flex"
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
              <span className="hidden sm:inline">New Form</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </header>

        <main
          className={
            flush
              ? 'flex w-full flex-1 flex-col'
              : 'w-full flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8'
          }
        >
          {children}
        </main>
      </div>
    </div>
  )
}
