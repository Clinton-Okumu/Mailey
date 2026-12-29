import { useEffect, useState, type ComponentType } from 'react'
import { SECTION_INFO, type AdminSection } from '../lib/adminNav'
import type { AdminUser } from '../lib/api'
import { AdminUsersPage } from '../pages/AdminUsersPage'
import { ErrorTrackingPage } from '../pages/ErrorTrackingPage'
import { OverviewPage } from '../pages/OverviewPage'
import { SecurityPage } from '../pages/SecurityPage'
import { StoragePage } from '../pages/StoragePage'
import { UsagePage } from '../pages/UsagePage'
import { UsersPage } from '../pages/UsersPage'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

const PAGES: Record<AdminSection, ComponentType<{ admin: AdminUser }>> = {
  overview: OverviewPage,
  users: UsersPage,
  usage: UsagePage,
  'admin-users': AdminUsersPage,
  'error-tracking': ErrorTrackingPage,
  security: SecurityPage,
  storage: StoragePage,
}

interface AdminShellProps {
  admin: AdminUser
  onLogout: () => void
}

export function AdminShell({ admin, onLogout }: AdminShellProps) {
  const [section, setSection] = useState<AdminSection>('overview')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    document.title = `${SECTION_INFO[section].title} — Mailey Admin`
  }, [section])

  // Mobile drawer: close on Escape or when the viewport grows past lg, and
  // lock background scrolling while it is open.
  useEffect(() => {
    if (!mobileNavOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false)
    }
    const desktopQuery = window.matchMedia('(min-width: 1024px)')
    const onViewportChange = () => {
      if (desktopQuery.matches) setMobileNavOpen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    desktopQuery.addEventListener('change', onViewportChange)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
      desktopQuery.removeEventListener('change', onViewportChange)
    }
  }, [mobileNavOpen])

  const selectSection = (next: AdminSection) => {
    setSection(next)
    setMobileNavOpen(false)
  }

  const pageInfo = SECTION_INFO[section]
  const ActivePage = PAGES[section]

  return (
    <div className="flex min-h-screen w-full bg-slate-50">
      {/* Desktop persistent sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <Sidebar
          admin={admin}
          activeSection={section}
          onSelect={selectSection}
          onLogout={onLogout}
        />
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="absolute inset-0 bg-slate-950/40"
          />
          <aside
            id="admin-mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
            className="relative flex h-full w-64 max-w-[80vw] flex-col overflow-y-auto border-r border-slate-200 bg-white shadow-xl"
          >
            <Sidebar
              admin={admin}
              activeSection={section}
              onSelect={selectSection}
              onLogout={onLogout}
              onClose={() => setMobileNavOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main viewport column: sticky topbar + page content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          title={pageInfo.title}
          subtitle={pageInfo.subtitle}
          navOpen={mobileNavOpen}
          onOpenNav={() => setMobileNavOpen(true)}
          onLogout={onLogout}
        />

        <main className="w-full flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <ActivePage admin={admin} />
        </main>
      </div>
    </div>
  )
}
