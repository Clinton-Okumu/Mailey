export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? 'http://localhost:8080' : 'https://api.mailey-mail.co.ke')
).replace(/\/+$/, '')

export interface EmailPrefs {
  product_updates: boolean
  setup_help: boolean
  submission_notifications: boolean
  quota_alerts: boolean
}

export type AccountType = 'personal' | 'organization'

export interface User {
  id: string
  email: string
  email_verified: boolean
  plan: string
  account_type: AccountType
  has_password: boolean
  has_google: boolean
  referral_source?: string
  full_name: string
  timezone: string
  email_prefs: EmailPrefs
  monthly_count: number
  monthly_limit: number
  quota_reset_at: string
  created_at: string
}

export interface AccessKey {
  id: string
  user_id: string
  label: string
  public_key: string
  recipient_email: string
  allowed_domains: string[]
  monthly_count: number
  monthly_limit: number
  last_reset_at: string
  ai_enabled: boolean
  auto_track_leads: boolean
  is_active: boolean
  created_at: string
}

export interface CreateKeyPayload {
  label: string
  allowed_domains: string[]
  ai_enabled: boolean
}

export interface UpdateKeyPayload {
  label?: string
  allowed_domains?: string[]
  ai_enabled?: boolean
  auto_track_leads?: boolean
  is_active?: boolean
}

export interface TestSubmissionPayload {
  subject?: string
  name?: string
  email?: string
  message?: string
  _gotcha?: string
}

export interface Submission {
  id: string
  access_key_id: string
  form_label: string
  user_id: string
  subject: string
  sender_email: string
  fields: Record<string, string>
  is_spam: boolean
  is_read: boolean
  ai_intent_tag: string
  ai_reply_draft: string
  source_host: string
  created_at: string
}

export interface SubmissionCounts {
  inbox: number
  spam: number
  all: number
}

export interface SubmissionListResult {
  success: true
  submissions: Submission[]
  counts: SubmissionCounts
  total: number
  limit: number
  offset: number
  has_more: boolean
}

export type LeadStage = 'new' | 'contacted' | 'qualified' | 'won' | 'lost'

export interface Lead {
  id: string
  user_id: string
  access_key_id: string
  form_label: string
  submission_id?: string
  name: string
  email: string
  subject: string
  message: string
  fields?: Record<string, string>
  source_host?: string
  ai_intent_tag?: string
  ai_reply_draft?: string
  stage: LeadStage
  notes: string
  next_follow_up?: string
  submission_created_at?: string
  created_at: string
  updated_at: string
}

export type APITokenScope = 'read' | 'write' | 'manage'

export interface APIToken {
  id: string
  user_id: string
  name: string
  token_prefix: string
  scope: APITokenScope
  last_used_at?: string
  expires_at?: string
  revoked_at?: string
  created_at: string
}

export interface LeadCounts {
  all: number
  needs_attention: number
  new: number
  contacted: number
  qualified: number
  won: number
  lost: number
}

export interface TestSubmissionResult {
  success: true
  message: string
  key?: AccessKey
  submission?: Submission
  honeypot_triggered?: boolean
  ai_spam_dropped?: boolean
  ai_intent_tag?: string
  status: number
  durationMs: number
}

export class ApiError extends Error {
  status: number
  retryAfter?: number
  constructor(status: number, message: string, retryAfter?: number) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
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
    const retryAfter =
      typeof data.retry_after === 'number' ? data.retry_after : undefined
    throw new ApiError(res.status, msg, retryAfter)
  }

  return data as T
}

export const api = {
  me: () => request<{ success: true; user: User }>('/api/v1/auth/me'),

  register: (
    email: string,
    password: string,
    referralSource?: string,
    accountType: AccountType = 'personal',
  ) =>
    request<{
      success: true
      user: User
      message?: string
      retry_after?: number
      verification_email_sent?: boolean
    }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        account_type: accountType,
        ...(referralSource ? { referral_source: referralSource } : {}),
      }),
    }),

  login: (email: string, password: string) =>
    request<{ success: true; user: User }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  googleAuth: (payload: {
    credential: string
    accountType?: AccountType
    referralSource?: string
  }) =>
    request<{
      success: true
      user: User
      message?: string
      created?: boolean
    }>('/api/v1/auth/google', {
      method: 'POST',
      body: JSON.stringify({
        credential: payload.credential,
        ...(payload.accountType ? { account_type: payload.accountType } : {}),
        ...(payload.referralSource
          ? { referral_source: payload.referralSource }
          : {}),
      }),
    }),

  forgotPassword: (email: string) =>
    request<{ success: true; message: string }>(
      '/api/v1/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
    ),

  resetPassword: (token: string, password: string) =>
    request<{ success: true; user: User; message?: string }>(
      '/api/v1/auth/reset-password',
      {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      },
    ),

  logout: () =>
    request<{ success: true }>('/api/v1/auth/logout', { method: 'POST' }),

  resendVerification: () =>
    request<{
      success: true
      message: string
      user?: User
      retry_after?: number
    }>('/api/v1/auth/resend-verification', { method: 'POST' }),

  updateProfile: (payload: {
    full_name?: string
    timezone?: string
    email_prefs?: EmailPrefs
  }) =>
    request<{ success: true; user: User }>('/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ success: true; message: string }>('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    }),

  exportData: () => request<Record<string, unknown>>('/api/v1/auth/export'),

  deleteAccount: () =>
    request<{ success: true; message: string }>('/api/v1/auth/me', {
      method: 'DELETE',
    }),

  listKeys: () =>
    request<{ success: true; keys: AccessKey[] }>('/api/v1/keys'),

  createKey: (payload: CreateKeyPayload) =>
    request<{ success: true; key: AccessKey }>('/api/v1/keys', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateKey: (id: string, payload: UpdateKeyPayload) =>
    request<{ success: true; key: AccessKey }>(`/api/v1/keys/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteKey: (id: string) =>
    request<{ success: true }>(`/api/v1/keys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  rotateKey: (id: string) =>
    request<{ success: true; key: AccessKey }>(
      `/api/v1/keys/${encodeURIComponent(id)}/rotate`,
      { method: 'POST' },
    ),

  sendTestSubmission: async (
    keyId: string,
    payload: TestSubmissionPayload = {},
  ): Promise<TestSubmissionResult> => {
    const startedAt = performance.now()
    const res = await fetch(
      `${API_BASE_URL}/api/v1/keys/${encodeURIComponent(keyId)}/test`,
      {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      },
    )
    const durationMs = Math.max(1, Math.round(performance.now() - startedAt))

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
          : `Test submission failed (${res.status})`
      throw new ApiError(res.status, msg)
    }

    return {
      success: true,
      message:
        typeof data.message === 'string'
          ? data.message
          : 'Test submission delivered.',
      key: data.key as AccessKey | undefined,
      submission: data.submission as Submission | undefined,
      honeypot_triggered: Boolean(data.honeypot_triggered),
      ai_spam_dropped: Boolean(data.ai_spam_dropped),
      ai_intent_tag:
        typeof data.ai_intent_tag === 'string' ? data.ai_intent_tag : undefined,
      status: res.status,
      durationMs,
    }
  },

  listSubmissions: (
    status: 'inbox' | 'spam' | 'all' = 'inbox',
    keyId = 'all',
    limit = 20,
    offset = 0,
  ) => {
    const params = new URLSearchParams({
      status,
      limit: String(limit),
      offset: String(offset),
    })
    if (keyId && keyId !== 'all') params.set('key_id', keyId)
    return request<SubmissionListResult>(`/api/v1/submissions?${params.toString()}`)
  },

  updateSubmission: (
    id: string,
    payload: { is_read?: boolean; is_spam?: boolean },
  ) =>
    request<{ success: true; submission: Submission }>(
      `/api/v1/submissions/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteSubmission: (id: string) =>
    request<{ success: true }>(
      `/api/v1/submissions/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  listLeads: (opts?: {
    stage?: string
    filter?: 'all' | 'needs_attention'
    email?: string
  }) => {
    const params = new URLSearchParams()
    if (opts?.stage && opts.stage !== 'all') params.set('stage', opts.stage)
    if (opts?.filter && opts.filter !== 'all') params.set('filter', opts.filter)
    if (opts?.email?.trim()) params.set('email', opts.email.trim())
    const qs = params.toString()
    return request<{ success: true; leads: Lead[]; counts: LeadCounts }>(
      `/api/v1/leads${qs ? `?${qs}` : ''}`,
    )
  },

  listUntrackedSubmissions: (keyId = 'all', limit = 20, offset = 0) => {
    const params = new URLSearchParams()
    if (keyId && keyId !== 'all') params.set('key_id', keyId)
    params.set('limit', String(limit))
    params.set('offset', String(offset))
    return request<{
      success: true
      submissions: Submission[]
      total: number
      limit: number
      offset: number
      has_more: boolean
    }>(`/api/v1/leads/untracked?${params.toString()}`)
  },

  trackSubmissionAsLead: (submissionId: string) =>
    request<{ success: true; lead: Lead }>('/api/v1/leads/from-submission', {
      method: 'POST',
      body: JSON.stringify({ submission_id: submissionId }),
    }),

  updateLead: (
    id: string,
    payload: { stage?: LeadStage; notes?: string; next_follow_up?: string },
  ) =>
    request<{ success: true; lead: Lead }>(
      `/api/v1/leads/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteLead: (id: string) =>
    request<{ success: true }>(`/api/v1/leads/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listAPITokens: () =>
    request<{ success: true; api_tokens: APIToken[] }>('/api/v1/api-tokens'),

  createAPIToken: (payload: {
    name: string
    scope: APITokenScope
    expires_in_days?: number
  }) =>
    request<{ success: true; api_token: APIToken; token: string; message: string }>(
      '/api/v1/api-tokens',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  revokeAPIToken: (id: string) =>
    request<{ success: true }>(`/api/v1/api-tokens/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
}
