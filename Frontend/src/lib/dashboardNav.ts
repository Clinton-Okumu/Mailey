import type { DashboardSection } from '../components/DashboardShell'

const DASHBOARD_SECTIONS: DashboardSection[] = [
  'inbox',
  'leads',
  'forms',
  'workspace',
  'account',
  'agent-access',
  'whats-new',
  'docs',
]

function isDashboardSection(value: string | null): value is DashboardSection {
  return value !== null && DASHBOARD_SECTIONS.includes(value as DashboardSection)
}

export interface DashboardLocation {
  section: DashboardSection
  formId: string | null
}

/** Read the active section and selected form from the current URL. */
export function parseDashboardLocation(): DashboardLocation {
  const params = new URLSearchParams(window.location.search)
  const rawSection = params.get('section')
  const section: DashboardSection = isDashboardSection(rawSection)
    ? rawSection
    : 'inbox'
  const formId = section === 'forms' ? params.get('form') : null
  return { section, formId }
}

/** Build the canonical URL for a dashboard section and optional form detail. */
export function buildDashboardUrl(
  section: DashboardSection,
  formId: string | null = null,
): string {
  const params = new URLSearchParams(window.location.search)
  if (section === 'inbox') params.delete('section')
  else params.set('section', section)

  if (section === 'forms' && formId) params.set('form', formId)
  else params.delete('form')

  const query = params.toString()
  return `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
}

/** Href for a sidebar navigation item. */
export function dashboardSectionHref(section: DashboardSection): string {
  return buildDashboardUrl(section, null)
}
