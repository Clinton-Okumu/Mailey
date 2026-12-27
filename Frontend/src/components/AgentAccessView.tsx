import { useEffect, useState, type FormEvent } from 'react'
import {
  api,
  API_BASE_URL,
  ApiError,
  type AccessKey,
  type APIToken,
  type APITokenScope,
} from '../lib/api'
import { buildFormAgentPrompt } from '../lib/agentPrompt'
import { SITE_URL } from '../lib/site'
import { CodeBlock } from './CodeBlock'

interface AgentAccessViewProps {
  keys: AccessKey[]
  onViewPlans: () => void
}

export function AgentAccessView({ keys, onViewPlans }: AgentAccessViewProps) {
  const [selectedKeyId, setSelectedKeyId] = useState('')
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [copiedToken, setCopiedToken] = useState(false)

  const [tokens, setTokens] = useState<APIToken[]>([])
  const [loadingTokens, setLoadingTokens] = useState(true)
  const [tokenError, setTokenError] = useState<string | null>(null)
  const [tokenName, setTokenName] = useState('')
  const [tokenScope, setTokenScope] = useState<APITokenScope>('read')
  const [tokenExpiryDays, setTokenExpiryDays] = useState('0')
  const [creatingToken, setCreatingToken] = useState(false)
  const [createdToken, setCreatedToken] = useState<string | null>(null)
  const [revokingId, setRevokingId] = useState<string | null>(null)

  const selectedKey =
    keys.find((k) => k.id === selectedKeyId) ??
    keys.find((k) => k.is_active) ??
    keys[0] ??
    null

  const endpoint = `${API_BASE_URL}/submit`

  const agentPrompt = selectedKey
    ? buildFormAgentPrompt({ endpoint, accessKey: selectedKey })
    : `Integrate Mailey as the form-to-email backend for this static site.

- Endpoint: POST ${endpoint}
- No form has been created yet. Create a form in the Mailey dashboard first, then copy its per-form AI prompt here.`

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(agentPrompt)
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 1600)
    } catch {
      // clipboard unavailable
    }
  }

  const loadTokens = async () => {
    setLoadingTokens(true)
    setTokenError(null)
    try {
      const res = await api.listAPITokens()
      setTokens(res.api_tokens)
    } catch (err) {
      setTokenError(
        err instanceof ApiError ? err.message : 'Failed to load API tokens.',
      )
    } finally {
      setLoadingTokens(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    const loadInitialTokens = async () => {
      try {
        const res = await api.listAPITokens()
        if (!cancelled) setTokens(res.api_tokens)
      } catch (err) {
        if (!cancelled) {
          setTokenError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load API tokens.',
          )
        }
      } finally {
        if (!cancelled) setLoadingTokens(false)
      }
    }
    void loadInitialTokens()
    return () => {
      cancelled = true
    }
  }, [])

  const handleCreateToken = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const name = tokenName.trim()
    if (!name) {
      setTokenError('Token name is required.')
      return
    }
    setCreatingToken(true)
    setTokenError(null)
    try {
      const days = Number.parseInt(tokenExpiryDays, 10)
      const res = await api.createAPIToken({
        name,
        scope: tokenScope,
        expires_in_days: Number.isFinite(days) && days > 0 ? days : 0,
      })
      setCreatedToken(res.token)
      setTokenName('')
      await loadTokens()
    } catch (err) {
      setTokenError(
        err instanceof ApiError ? err.message : 'Failed to create API token.',
      )
    } finally {
      setCreatingToken(false)
    }
  }

  const handleRevokeToken = async (token: APIToken) => {
    setRevokingId(token.id)
    setTokenError(null)
    try {
      await api.revokeAPIToken(token.id)
      setTokens((prev) => prev.filter((t) => t.id !== token.id))
    } catch (err) {
      setTokenError(
        err instanceof ApiError ? err.message : 'Failed to revoke API token.',
      )
    } finally {
      setRevokingId(null)
    }
  }

  const copyCreatedToken = async () => {
    if (!createdToken) return
    try {
      await navigator.clipboard.writeText(createdToken)
      setCopiedToken(true)
      setTimeout(() => setCopiedToken(false), 1600)
    } catch {
      // clipboard unavailable
    }
  }

  const mcpEndpoint = endpoint.replace(/\/submit$/, '/mcp')

  return (
    <div className="w-full space-y-8 pb-12">
      {/* Header */}
      <div className="border-b border-slate-200 pb-6">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Connect and manage agents
        </h2>
        <p className="mt-1 max-w-xl text-sm text-slate-500">
          Connect ChatGPT, Claude, Cursor, Windsurf, or Gemini CLI to this
          workspace. Your integration follows the forms you can access.
        </p>
      </div>

      {/* 1. Connect a provider */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">
            Connect a provider
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Copy a ready-to-use prompt for your coding agent, connect via the
            hosted MCP server below, or use an API token for programmatic
            access.
          </p>
        </div>

        <div className="space-y-4 lg:col-span-8">
          {/* Coding agent prompt card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Coding agent onboarding prompt
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  Works immediately on the free plan with Cursor, Claude Code,
                  Windsurf, and Gemini CLI.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {keys.length > 0 && (
                  <select
                    aria-label="Select form for agent prompt"
                    value={selectedKey?.id ?? ''}
                    onChange={(e) => setSelectedKeyId(e.target.value)}
                    className="max-w-[55vw] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 sm:max-w-xs"
                  >
                    {keys.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => void copyPrompt()}
                  className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  {copiedPrompt ? 'Copied!' : 'Copy prompt'}
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock code={agentPrompt} language="prompt" className="p-4" />
            </div>
          </div>

          {/* Hosted MCP server */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <h4 className="text-sm font-bold text-slate-900">
              Hosted MCP server
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Connect Claude Code, Cursor, Claude Desktop, or any MCP client to
              manage your forms, submissions, and leads directly through your
              Mailey account.
            </p>
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`POST ${mcpEndpoint}
Authorization: Bearer <api-token>
Content-Type: application/json
Accept: application/json, text/event-stream

# Create a scoped token below (Agent access → API tokens),
# or use a dashboard session token from /api/v1/auth/login.`}
                language="bash"
                className="p-4"
              />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Scopes: <code className="font-mono">read</code> lists forms,
              submissions, and leads; <code className="font-mono">write</code>{' '}
              also creates/updates them;{' '}
              <code className="font-mono">manage</code> additionally allows
              rotate/delete — always with explicit confirmation. Tools include{' '}
              <code className="font-mono">list_forms</code>,{' '}
              <code className="font-mono">create_form</code>,{' '}
              <code className="font-mono">list_submissions</code>,{' '}
              <code className="font-mono">list_leads</code>, and{' '}
              <code className="font-mono">update_lead</code>. See{' '}
              <strong className="font-semibold text-slate-700">
                Docs → MCP Server
              </strong>{' '}
              for client setup snippets.
            </p>
            <button
              type="button"
              onClick={onViewPlans}
              className="mt-3 text-xs font-semibold text-slate-900 underline decoration-slate-300 underline-offset-2 transition hover:decoration-slate-900"
            >
              View workspace plans
            </button>
          </div>
        </div>
      </section>

      {/* 2. API tokens */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">API tokens</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Long-lived, scoped tokens for MCP clients and programmatic access.
            Tokens are shown only once at creation — copy yours then.
          </p>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-500">
            <li><code className="font-mono font-semibold text-slate-700">read</code> — list forms, submissions, and leads</li>
            <li><code className="font-mono font-semibold text-slate-700">write</code> — read + create/update/track</li>
            <li><code className="font-mono font-semibold text-slate-700">manage</code> — write + rotate/delete (always confirm)</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">Personal API tokens</h4>
              <p className="mt-1 text-xs text-slate-500">
                Use a token as <code className="font-mono">Authorization: Bearer &lt;token&gt;</code> on{' '}
                <code className="font-mono">POST {mcpEndpoint}</code>. Revoking is immediate.
              </p>
            </div>
            <button
              type="button"
              disabled={loadingTokens}
              onClick={() => void loadTokens()}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {loadingTokens ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {tokenError && (
            <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {tokenError}
            </div>
          )}

          {createdToken && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-semibold text-amber-900">
                Copy your new token now — it will not be shown again.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-amber-200 bg-white px-3 py-2 font-mono text-xs text-slate-900">
                  {createdToken}
                </code>
                <button
                  type="button"
                  onClick={() => void copyCreatedToken()}
                  className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  {copiedToken ? 'Copied!' : 'Copy token'}
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleCreateToken} className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Token name</span>
              <input
                value={tokenName}
                onChange={(e) => setTokenName(e.target.value)}
                placeholder="Cursor — read only"
                maxLength={100}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 sm:col-span-2"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Scope</span>
              <select
                value={tokenScope}
                onChange={(e) => setTokenScope(e.target.value as APITokenScope)}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900"
              >
                <option value="read">read — list only</option>
                <option value="write">write — create &amp; update</option>
                <option value="manage">manage — write + delete/rotate</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Expires</span>
              <select
                value={tokenExpiryDays}
                onChange={(e) => setTokenExpiryDays(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900"
              >
                <option value="0">Never</option>
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="365">365 days</option>
              </select>
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creatingToken}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {creatingToken ? 'Creating...' : 'Create token'}
              </button>
            </div>
          </form>

          <div className="mt-5">
            {loadingTokens ? (
              <p className="text-xs text-slate-400">Loading tokens...</p>
            ) : tokens.length === 0 ? (
              <p className="text-xs text-slate-500">No API tokens yet. Create one above to connect an MCP client.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {tokens.map((tok) => (
                  <li key={tok.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900">
                        {tok.name}
                        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">{tok.scope}</span>
                        <span className="font-mono font-normal text-slate-400">{tok.token_prefix}••••</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Created {new Date(tok.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        {tok.last_used_at ? ` · Last used ${new Date(tok.last_used_at).toLocaleString()}` : ' · Not used yet'}
                        {tok.expires_at ? ` · Expires ${new Date(tok.expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : ' · No expiry'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={revokingId === tok.id}
                      onClick={() => void handleRevokeToken(tok)}
                      className="shrink-0 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      {revokingId === tok.id ? 'Revoking...' : 'Revoke'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Footer help link */}
      <p className="text-xs text-slate-500">
        Need setup help?{' '}
        <a
          href={`${SITE_URL}/llms.txt`}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-slate-800 underline decoration-slate-300 underline-offset-2 hover:text-slate-950"
        >
          Read the agent access guide (/llms.txt)
        </a>
        .
      </p>
    </div>
  )
}
