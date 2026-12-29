export type AdminSection =
  | 'overview'
  | 'users'
  | 'usage'
  | 'admin-users'
  | 'error-tracking'
  | 'security'
  | 'storage'

export interface NavItem {
  id: AdminSection
  label: string
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'usage', label: 'Usage' },
  { id: 'admin-users', label: 'Admin users' },
  { id: 'error-tracking', label: 'Error tracking' },
  { id: 'security', label: 'Security' },
  { id: 'storage', label: 'Storage' },
]

export const SECTION_INFO: Record<
  AdminSection,
  { title: string; subtitle: string }
> = {
  overview: {
    title: 'Admin overview',
    subtitle: 'Health status and a snapshot of the Mailey workspace.',
  },
  users: {
    title: 'Users',
    subtitle: 'Every Mailey account, their forms, and their plans.',
  },
  usage: {
    title: 'Usage',
    subtitle: 'Per-user submission volume and quota consumption.',
  },
  'admin-users': {
    title: 'Admin users',
    subtitle: 'Mailey staff who can access this admin console.',
  },
  'error-tracking': {
    title: 'Error tracking',
    subtitle: 'Server errors, failed email deliveries, and incidents.',
  },
  security: {
    title: 'Security',
    subtitle: 'Admin sessions, login activity, and access controls.',
  },
  storage: {
    title: 'Storage',
    subtitle: 'Database size, growth trends, and Neon usage.',
  },
}
