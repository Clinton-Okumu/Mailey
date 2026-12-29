// In local dev the Vite proxy serves /api from the same origin, so the default
// is a relative base URL. Production sets VITE_API_URL (e.g. the API domain).
export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? '' : 'https://api.mailey-mail.co.ke')
).replace(/\/+$/, '')

export interface AdminUser {
  id: string
  email: string
  email_verified: boolean
  plan: string
  account_type: 'personal' | 'organization'
  full_name: string
  is_admin: boolean
  created_at: string
}

export interface AdminTotals {
  users: number
  forms: number
  active_forms: number
  submissions: number
  spam_submissions: number
  submissions_this_month: number
  leads: number
  storage_bytes: number
  app_storage_bytes: number
  verified_users: number
  unverified_users: number
  new_users_7d: number
  new_users_30d: number
  free_users: number
  paid_users: number
  personal_accounts: number
  organization_accounts: number
}

export interface AdminUserRow {
  id: string
  email: string
  full_name: string
  account_type: 'personal' | 'organization'
  plan: string
  email_verified: boolean
  is_admin: boolean
  is_suspended: boolean
  created_at: string
  forms_count: number
  submissions_count: number
  leads_count: number
}

export type ErrorPriority = 'low' | 'medium' | 'high'
export type ErrorStatus = 'open' | 'closed'

export interface ErrorReport {
  id: string
  title: string
  description: string
  priority: ErrorPriority
  status: ErrorStatus
  created_by?: string
  created_at: string
  updated_at: string
}

export interface AdminAccount {
  id: string
  email: string
  full_name: string
  email_verified: boolean
  is_suspended: boolean
  created_at: string
}

export interface StorageUserRow {
  id: string
  email: string
  full_name: string
  account_type: 'personal' | 'organization'
  plan: string
  is_suspended: boolean
  forms_count: number
  submissions_count: number
  leads_count: number
  storage_bytes: number
  quota_used: number
  quota_limit: number
}

export interface AdminUsageRow {
  id: string
  email: string
  full_name: string
  account_type: 'personal' | 'organization'
  plan: string
  is_suspended: boolean
  forms_count: number
  quota_used: number
  quota_limit: number
  submissions_total: number
  submissions_this_month: number
}

export interface UsageDay {
  date: string
  count: number
  spam: number
}

export interface UsageHour {
  hour: number
  count: number
  spam: number
}

export interface UserUsageResponse {
  success: true
  user: {
    id: string
    email: string
    full_name: string
    plan: string
    is_suspended: boolean
  }
  year: number
  month: number
  day: number | null
  years: number[]
  daily: UsageDay[]
  hourly?: UsageHour[]
  monthly_total: number
}

export interface SecurityMonthlyPoint {
  month: string
  count: number
  spam: number
}

export interface SecurityOverviewResponse {
  success: true
  quota_used: number
  quota_limit: number
  submissions_this_month: number
  submissions_total: number
  spam_blocked_total: number
  spam_blocked_this_month: number
  monthly: SecurityMonthlyPoint[]
  resend_monthly_cap: number
  resend_daily_cap: number
}

export interface SecurityBucket {
  key: string
  count: number
  spam: number
}

export interface SecuritySeriesResponse {
  success: true
  granularity: 'year' | 'month' | 'day'
  years: number[]
  series: SecurityBucket[]
  total: number
  spam_total: number
  year: number | null
  month: number | null
}

export interface AdminOverview {
  success: true
  health: { backend: string; database: string }
  totals: AdminTotals
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })

  let data: Record<string, unknown> = {}
  try {
    data = (await res.json()) as Record<string, unknown>
  } catch {
    // non-JSON response
  }

  if (!res.ok) {
    const msg =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed (${res.status})`
    throw new ApiError(res.status, msg)
  }

  return data as T
}

export const api = {
  me: () => request<{ success: true; user: AdminUser }>('/api/v1/auth/me'),

  // Email + password sign-in reusing the existing Mailey auth endpoint.
  login: (email: string, password: string) =>
    request<{ success: true; user: AdminUser }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  // Google Identity Services sign-in sharing the dashboard's OAuth client.
  googleAuth: (credential: string) =>
    request<{ success: true; user: AdminUser }>('/api/v1/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    }),

  logout: () =>
    request<{ success: true }>('/api/v1/auth/logout', { method: 'POST' }),

  // Session-authenticated, admin-guarded endpoint. Returns 403 for non-admins.
  adminMe: () =>
    request<{ success: true; admin: AdminUser }>('/api/v1/admin/me'),

  // Health + workspace totals for the admin overview.
  adminOverview: () => request<AdminOverview>('/api/v1/admin/overview'),

  // Security page: quota usage, Resend caps, spam totals, 12-month series.
  adminSecurity: () =>
    request<SecurityOverviewResponse>('/api/v1/admin/security'),

  // Security page drill-down: all-time years, months for a year, or days for
  // a year + month (UTC).
  securitySubmissions: (params: { year?: number; month?: number }) => {
    const search = new URLSearchParams()
    if (params.year !== undefined) search.set('year', String(params.year))
    if (params.month !== undefined) search.set('month', String(params.month))
    const qs = search.toString()
    return request<SecuritySeriesResponse>(
      `/api/v1/admin/security/submissions${qs ? `?${qs}` : ''}`,
    )
  },

  adminErrors: (params: {
    limit: number
    offset: number
    q?: string
    status?: ErrorStatus
    priority?: ErrorPriority
  }) => {
    const search = new URLSearchParams({
      limit: String(params.limit),
      offset: String(params.offset),
    })
    if (params.q) search.set('q', params.q)
    if (params.status) search.set('status', params.status)
    if (params.priority) search.set('priority', params.priority)
    return request<{
      success: true
      errors: ErrorReport[]
      total: number
      limit: number
      offset: number
    }>(`/api/v1/admin/errors?${search.toString()}`)
  },

  createError: (payload: {
    title: string
    description: string
    priority: ErrorPriority
  }) =>
    request<{ success: true; report: ErrorReport }>('/api/v1/admin/errors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateError: (
    id: string,
    payload: Partial<{
      title: string
      description: string
      priority: ErrorPriority
      status: ErrorStatus
    }>,
  ) =>
    request<{ success: true; report: ErrorReport }>(
      `/api/v1/admin/errors/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),

  deleteError: (id: string) =>
    request<{ success: true }>(
      `/api/v1/admin/errors/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  // Batch/single/all error export for AI. Omit ids to export every error.
  exportErrors: (ids?: string[]) => {
    const qs =
      ids && ids.length > 0
        ? `?ids=${encodeURIComponent(ids.join(','))}`
        : ''
    return request<{ success: true; errors: ErrorReport[]; count: number }>(
      `/api/v1/admin/errors/export${qs}`,
    )
  },

  adminAdmins: (params: { limit: number; offset: number; q?: string }) => {
    const search = new URLSearchParams({
      limit: String(params.limit),
      offset: String(params.offset),
    })
    if (params.q) search.set('q', params.q)
    return request<{
      success: true
      admins: AdminAccount[]
      total: number
      limit: number
      offset: number
    }>(`/api/v1/admin/admins?${search.toString()}`)
  },

  createAdmin: (payload: {
    email: string
    full_name: string
    password: string
  }) =>
    request<{ success: true; admin: AdminAccount }>('/api/v1/admin/admins', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdmin: (
    id: string,
    payload: { email?: string; full_name?: string; password?: string },
  ) =>
    request<{ success: true; admin: AdminAccount }>(
      `/api/v1/admin/admins/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),

  deleteAdmin: (id: string) =>
    request<{ success: true }>(
      `/api/v1/admin/admins/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  adminStorage: (params: { limit: number; offset: number; q?: string }) => {
    const search = new URLSearchParams({
      limit: String(params.limit),
      offset: String(params.offset),
    })
    if (params.q) search.set('q', params.q)
    return request<{
      success: true
      users: StorageUserRow[]
      total: number
      limit: number
      offset: number
      database_bytes: number
      app_storage_bytes: number
    }>(`/api/v1/admin/storage?${search.toString()}`)
  },

  freeUserSpace: (id: string) =>
    request<{
      success: true
      deleted_submissions: number
      deleted_leads: number
      reset_forms: number
      message: string
    }>(`/api/v1/admin/users/${encodeURIComponent(id)}/free-space`, {
      method: 'POST',
    }),

  adminUsage: (params: { limit: number; offset: number; q?: string }) => {
    const search = new URLSearchParams({
      limit: String(params.limit),
      offset: String(params.offset),
    })
    if (params.q) search.set('q', params.q)
    return request<{
      success: true
      users: AdminUsageRow[]
      total: number
      limit: number
      offset: number
    }>(`/api/v1/admin/usage?${search.toString()}`)
  },

  adminUserUsage: (
    id: string,
    params: { year?: number; month?: number; day?: number },
  ) => {
    const search = new URLSearchParams()
    if (params.year !== undefined) search.set('year', String(params.year))
    if (params.month !== undefined) search.set('month', String(params.month))
    if (params.day !== undefined) search.set('day', String(params.day))
    const qs = search.toString()
    return request<UserUsageResponse>(
      `/api/v1/admin/users/${encodeURIComponent(id)}/usage${qs ? `?${qs}` : ''}`,
    )
  },

  adminUsers: (params: { limit: number; offset: number; q?: string }) => {
    const search = new URLSearchParams({
      limit: String(params.limit),
      offset: String(params.offset),
    })
    if (params.q) search.set('q', params.q)
    return request<{
      success: true
      users: AdminUserRow[]
      total: number
      limit: number
      offset: number
    }>(`/api/v1/admin/users?${search.toString()}`)
  },

  setUserSuspended: (id: string, suspended: boolean) =>
    request<{ success: true; suspended: boolean }>(
      `/api/v1/admin/users/${encodeURIComponent(id)}/suspension`,
      { method: 'PATCH', body: JSON.stringify({ suspended }) },
    ),

  deleteUser: (id: string) =>
    request<{ success: true }>(
      `/api/v1/admin/users/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  migrateUser: (id: string) =>
    request<{
      success: true
      message: string
      counts: { forms: number; submissions: number; leads: number }
    }>(`/api/v1/admin/users/${encodeURIComponent(id)}/migrate`, {
      method: 'POST',
    }),
}
