export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8080'
).replace(/\/+$/, '')

export interface User {
  id: string
  email: string
  email_verified: boolean
  plan: string
  referral_source?: string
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
  is_active?: boolean
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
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
  me: () => request<{ success: true; user: User }>('/api/v1/auth/me'),

  register: (email: string, password: string, referralSource?: string) =>
    request<{ success: true; user: User; message?: string }>(
      '/api/v1/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          ...(referralSource ? { referral_source: referralSource } : {}),
        }),
      },
    ),

  login: (email: string, password: string) =>
    request<{ success: true; user: User }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    request<{ success: true }>('/api/v1/auth/logout', { method: 'POST' }),

  resendVerification: () =>
    request<{ success: true; message: string }>(
      '/api/v1/auth/resend-verification',
      { method: 'POST' },
    ),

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

  sendTestSubmission: async (publicKey: string, label: string) => {
    const res = await fetch(`${API_BASE_URL}/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        accessKey: publicKey,
        subject: `Test submission from ${label}`,
        name: 'Mailey Test',
        email: 'test@mailey.dev',
        message:
          'This is a live test submission triggered from your Mailey dashboard.',
      }),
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
          : `Test submission failed (${res.status})`
      throw new ApiError(res.status, msg)
    }

    return data as { success: true; message?: string }
  },
}
