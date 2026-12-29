import { useState } from 'react'
import type { AccessKey, User } from '../lib/api'

interface WorkspaceViewProps {
  user: User
  keys: AccessKey[]
  resending: boolean
  onResendVerification: () => void
  onOpenForms: () => void
  onOpenLeads: () => void
}

type WorkspaceTab =
  | 'plan'
  | 'billing'
  | 'ai-credits'
  | 'custom-domain'
  | 'emails'
  | 'team'
  | 'zapier'
type BillingCycle = 'monthly' | 'yearly'
type PlanId = 'free' | 'pro' | 'agency'

export function WorkspaceView({
  user,
  keys,
  resending,
  onResendVerification,
  onOpenForms,
  onOpenLeads,
}: WorkspaceViewProps) {
  const [tab, setTab] = useState<WorkspaceTab>('plan')
  const [billing, setBilling] = useState<BillingCycle>('yearly')
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('free')

  const workspaceName = user.email.split('@')[0] || 'Personal'
  // Monthly submission quota is account-wide (shared across all forms).
  const totalSubmissions = user.monthly_count ?? 0
  const totalCapacity = Math.max(1, user.monthly_limit || 250)
  const aiEnabledCount = keys.filter((k) => k.ai_enabled).length
  const allDomains = Array.from(
    new Set(keys.flatMap((k) => k.allowed_domains)),
  )

  const plans = [
    {
      id: 'free' as const,
      name: 'Free',
      badge: 'Current plan',
      tagline: 'Stateless form-to-email for personal & static sites',
      monthlyPrice: '$0',
      yearlyPrice: '$0',
      monthlyNote: 'Free forever · No credit card required',
      yearlyNote: 'Free forever · No credit card required',
      features: [
        'Unlimited Forms',
        '250 Monthly Submissions',
        'Unlimited Domains',
        'Advanced Spam Protection',
        'hCaptcha Integration',
        'Custom Redirect Page',
        'All Basic Features',
      ],
    },
    {
      id: 'pro' as const,
      name: 'Pro',
      badge: 'Coming soon',
      tagline: 'Custom sending domain and higher daily throughput',
      monthlyPrice: '$17',
      yearlyPrice: '$14',
      monthlyNote: 'Billed monthly · Save $36 a year with yearly billing',
      yearlyNote: '$173 billed yearly · You save $36 a year',
      features: [
        'Everything from Free Plan',
        '10k Monthly Submissions',
        'Team Collaboration',
        'File Upload / Attachments',
        'reCaptcha & Cloudflare Turnstile',
        'Autoresponders / Auto Reply',
        'Restrict to Domains',
        '3rd Party Integrations (Webhooks)',
        'Google Sheets, Notion, Slack, etc.',
        'Multiple Email Recipients',
        'Add CC Emails & more..',
      ],
    },
    {
      id: 'agency' as const,
      name: 'Agency',
      badge: 'Coming soon',
      tagline: 'Client workspaces and custom domain routing at scale',
      monthlyPrice: '$46',
      yearlyPrice: '$39',
      monthlyNote: 'Billed monthly · Save $80 a year with yearly billing',
      yearlyNote: '$463 billed yearly · You save $80 a year',
      features: [
        '20k Monthly Submissions',
        'Team Collaboration',
        '20 Email Addresses Included',
        'Unlimited Emails with add-ons',
        'Manage from single account',
        'Dedicated Support',
      ],
    },
  ]

  const activePlanObj = plans.find((p) => p.id === selectedPlan) ?? plans[0]
  const submissionPct = Math.min(
    100,
    Math.round((totalSubmissions / Math.max(1, totalCapacity)) * 100),
  )

  return (
    <div className="w-full space-y-6">
      {/* Workspace header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {workspaceName}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Your plan, usage, verified inbox, and domain rules. Switch tabs below.
        </p>
      </div>

      {/* Horizontal underline tabs */}
      <div
        role="group"
        aria-label="Workspace settings tabs"
        className="flex items-center gap-1 overflow-x-auto border-b border-slate-200"
      >
        {(
          [
            { id: 'plan', label: 'Plan & usage' },
            { id: 'billing', label: 'Billing' },
            { id: 'ai-credits', label: 'AI credits' },
            { id: 'custom-domain', label: 'Custom domain' },
            { id: 'emails', label: 'Verified emails' },
            { id: 'team', label: 'Team' },
            { id: 'zapier', label: 'Zapier' },
          ] as const
        ).map((item) => {
          const isCurrent = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isCurrent}
              onClick={() => setTab(item.id)}
              className={`relative shrink-0 px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${
                isCurrent
                  ? 'text-slate-900'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.label}
              {isCurrent && (
                <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-slate-900" />
              )}
            </button>
          )
        })}
      </div>

      {tab === 'plan' && (
        <div className="space-y-6">
          {/* Plan selector card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-slate-900">
                Your Mailey plan
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                <strong>{workspaceName}</strong> is currently on the{' '}
                <strong className="uppercase">{user.plan}</strong> plan ($0/mo).
              </p>
            </div>

            {/* Monthly / Yearly toggle */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2">
                {(['monthly', 'yearly'] as const).map((cycle) => {
                  const active = billing === cycle
                  return (
                    <button
                      key={cycle}
                      type="button"
                      onClick={() => setBilling(cycle)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold capitalize transition ${
                        active
                          ? 'border-slate-900 bg-white text-slate-900 shadow-2xs'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`h-3 w-3 rounded-full border-2 ${
                          active
                            ? 'border-slate-900 bg-slate-900'
                            : 'border-slate-300 bg-white'
                        }`}
                      />
                      {cycle}
                    </button>
                  )
                })}
              </div>
              <span className="text-xs text-slate-500">
                Yearly savings shown for upcoming paid tiers
              </span>
            </div>

            {/* 3-column plan cards */}
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
              {plans.map((plan) => {
                const isSelected = selectedPlan === plan.id
                const price =
                  billing === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlan(plan.id)}
                    className={`flex flex-col rounded-2xl border p-5 text-left transition ${
                      isSelected
                        ? 'border-slate-900 bg-white ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                        <span
                          className={`h-3.5 w-3.5 rounded-full border-2 ${
                            isSelected
                              ? 'border-slate-900 bg-slate-900'
                              : 'border-slate-300 bg-white'
                          }`}
                        />
                        {plan.name}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {plan.badge}
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                      {plan.tagline}
                    </p>

                    <div className="mt-4">
                      <span className="text-2xl font-bold tracking-tight text-slate-900">
                        {price}
                      </span>
                      <span className="ml-1 text-xs text-slate-500">/ month</span>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {billing === 'yearly'
                          ? plan.yearlyNote
                          : plan.monthlyNote}
                      </p>
                    </div>

                    <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-700">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <svg
                            aria-hidden="true"
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-900"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.25"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                )
              })}
            </div>

            {/* Bottom summary bar */}
            <div className="mt-6 flex flex-col justify-between gap-4 border-t border-slate-200 pt-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {activePlanObj.name} ·{' '}
                  {billing === 'yearly' ? 'Yearly' : 'Monthly'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activePlanObj.id === 'free'
                    ? 'You are on the permanent $0/month free tier. No card required.'
                    : 'Paid tiers are on the roadmap — enjoy full free-tier access in the meantime.'}
                </p>
              </div>
              <button
                type="button"
                disabled={activePlanObj.id !== 'free'}
                onClick={onOpenForms}
                className="w-full shrink-0 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:w-auto sm:text-sm"
              >
                {activePlanObj.id === 'free'
                  ? 'Manage your forms'
                  : `${activePlanObj.name} coming soon`}
              </button>
            </div>
          </section>

          {/* This period's usage card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <h3 className="text-sm font-bold text-slate-900">
              This period&apos;s usage
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Rolling 30-day counter for your account — shared across all
              forms and reset automatically.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Submissions</span>
                  <span className="font-mono font-medium text-slate-900">
                    {totalSubmissions} / {totalCapacity}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-900 transition-all"
                    style={{ width: `${submissionPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Forms</span>
                  <span className="font-mono font-medium text-slate-900">
                    {keys.length} / unlimited
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-900"
                    style={{ width: keys.length > 0 ? '25%' : '0%' }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">AI-triaged forms</span>
                  <span className="font-mono font-medium text-slate-900">
                    {aiEnabledCount} / {keys.length}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-900 transition-all"
                    style={{
                      width:
                        keys.length > 0
                          ? `${Math.round((aiEnabledCount / keys.length) * 100)}%`
                          : '0%',
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Payload storage</span>
                  <span className="font-mono font-medium text-slate-900">
                    0 B (Stateless)
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-0 rounded-full bg-slate-900" />
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Billing</h3>
            <p className="mt-1 text-xs text-slate-500">
              Manage your payment method and download past invoices.
            </p>
            <div className="mt-5 flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Free plan ($0.00 / month)
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  No payment method on file. You will never be charged
                  automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('plan')}
                className="shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                View plans
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <h4 className="text-sm font-bold text-slate-900">Invoices</h4>
            <p className="mt-4 text-xs text-slate-500">No invoices yet.</p>
          </section>
        </div>
      )}

      {tab === 'ai-credits' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">AI credits</h3>
              <p className="mt-1 text-xs text-slate-500">
                Opt-in per form using Mailey&apos;s free-tier AI triage inside a
                strict 1.5s fail-open timeout.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLeads}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              Configure in Leads
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-medium text-slate-500">
                Active AI forms
              </p>
              <p className="mt-1.5 font-mono text-xl font-bold text-slate-900">
                {aiEnabledCount} / {keys.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-medium text-slate-500">
                Triage billing
              </p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                Included free ($0/month)
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Falls back to standard delivery on timeout.
              </p>
            </div>
          </div>
        </section>
      )}

      {tab === 'custom-domain' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Custom sending domain
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Free-tier emails are sent from{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
                    forms@mailey-mail.co.ke
                  </code>
                  . Custom sending domains (SPF/DKIM/DMARC) are planned for Pro.
                </p>
              </div>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                Pro · Coming soon
              </span>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Allowed submission domains (Origin / Referer lock)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Restrict which websites can post to your forms and protect{' '}
                  <code className="font-mono">redirectTo</code> URLs.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenForms}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Edit per form
              </button>
            </div>

            {allDomains.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-500">
                No domain restrictions set yet. All forms currently accept
                submissions from any Origin.
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                {allDomains.map((domain) => (
                  <span
                    key={domain}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-800"
                  >
                    {domain}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'emails' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
          <h3 className="text-base font-bold text-slate-900">
            Verified recipient emails
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            On the free plan, all form submissions are locked to your verified
            account email to prevent third-party inbox spam.
          </p>

          <div className="mt-5 flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {user.email}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Primary account email · Used by all {keys.length} forms
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    user.email_verified ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {user.email_verified ? 'Verified' : 'Pending verification'}
              </span>
              {!user.email_verified && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={onResendVerification}
                  className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {resending ? 'Sending...' : 'Resend link'}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {tab === 'team' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Team</h3>
              <p className="mt-1 text-xs text-slate-500">
                People with access to this workspace. Multi-member workspaces
                are planned for Pro &amp; Agency.
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              1 / 1 seat
            </span>
          </div>

          <div className="mt-5 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {user.email}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Workspace owner</p>
            </div>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Owner
            </span>
          </div>
        </section>
      )}

      {tab === 'zapier' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Zapier &amp; Webhooks
              </h3>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
                Mailey currently dispatches submissions straight to your email
                inbox via Resend with zero stored payloads. Outbound webhook
                forwarding for Zapier, Make, and Slack is on the roadmap.
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              Coming soon
            </span>
          </div>
        </section>
      )}
    </div>
  )
}
