import { useState } from 'react'
import { API_BASE_URL, type AccessKey } from '../lib/api'
import { buildFormAgentPrompt } from '../lib/agentPrompt'
import { CodeBlock } from './CodeBlock'

interface AgentAccessViewProps {
  keys: AccessKey[]
  onViewPlans: () => void
}

const SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://mailey.dev').replace(
  /\/+$/,
  '',
)

export function AgentAccessView({ keys, onViewPlans }: AgentAccessViewProps) {
  const [selectedKeyId, setSelectedKeyId] = useState('')
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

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

  const handleRefreshConnections = () => {
    setRefreshing(true)
    setTimeout(() => setRefreshing(false), 400)
  }

  return (
    <div className="w-full space-y-8 pb-12">
      {/* Header */}
      <div className="border-b border-slate-200 pb-6">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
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
            Copy a ready-to-use prompt for your coding agent, or connect via
            OAuth / MCP when workspace agent sync is available.
          </p>
        </div>

        <div className="space-y-4 lg:col-span-8">
          {/* Coding agent prompt card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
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
              <div className="flex items-center gap-2">
                {keys.length > 0 && (
                  <select
                    aria-label="Select form for agent prompt"
                    value={selectedKey?.id ?? ''}
                    onChange={(e) => setSelectedKeyId(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900"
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
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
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
                code={`POST ${endpoint.replace(/\/submit$/, '/mcp')}
Authorization: Bearer <session token>
Content-Type: application/json
Accept: application/json, text/event-stream

# Get a 7-day session token:
curl -X POST ${API_BASE_URL}/api/v1/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"email":"you@example.com","password":"your-password"}'`}
                language="bash"
                className="p-4"
              />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Tools include <code className="font-mono">list_forms</code>,{' '}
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

      {/* 2. Connected agents */}
      <section className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Connected agents</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Review and revoke agents approved for this workspace. No per-form
            selection is needed.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-8">
          <h4 className="text-sm font-bold text-slate-900">
            OAuth connections
          </h4>
          <p className="mt-1 text-xs text-slate-500">
            Members see their own connections. Workspace owners can revoke any
            connection in this workspace.
          </p>

          <div className="mt-4 border-b border-slate-100 pb-4">
            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefreshConnections}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {refreshing ? 'Refreshing...' : 'Refresh connections'}
            </button>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            No OAuth connections for this workspace.
          </p>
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
