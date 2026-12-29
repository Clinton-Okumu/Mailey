import { useMemo, useState } from 'react'
import { API_BASE_URL, type AccessKey } from '../lib/api'
import {
  buildSnippet,
  getSnippetOption,
  SNIPPET_OPTIONS,
  type SnippetId,
} from '../lib/snippets'
import { CodeBlock } from './CodeBlock'

interface DocsViewProps {
  keys: AccessKey[]
  onOpenForms: () => void
  openFormsLabel?: string
}

interface DocsPage {
  id: string
  section: string
  title: string
  description: string
  keywords: string
}

const DOC_PAGES: DocsPage[] = [
  {
    id: 'introduction',
    section: 'Getting Started',
    title: 'Introduction',
    description: 'What Mailey is and how form-to-email delivery works.',
    keywords: 'overview start mail static form',
  },
  {
    id: 'quick-start',
    section: 'Getting Started',
    title: 'Quick Start',
    description: 'Send your first submission in under two minutes.',
    keywords: 'setup endpoint access key html form',
  },
  {
    id: 'installation',
    section: 'Getting Started',
    title: 'Installation & Snippets',
    description: 'Copy-ready examples for every framework and language.',
    keywords: 'html react next vue nuxt svelte astro fetch curl integration',
  },
  {
    id: 'magic-fields',
    section: 'Getting Started',
    title: 'Magic Fields',
    description: 'Reserved field names that change how Mailey handles a submission.',
    keywords: 'subject redirect replyto gotcha honeypot accesskey',
  },
  {
    id: 'http-responses',
    section: 'Getting Started',
    title: 'HTTP Responses',
    description: 'Status codes, JSON envelopes, and redirects.',
    keywords: 'api reference status error redirect json 429 403',
  },
  {
    id: 'email-format',
    section: 'Form Behavior',
    title: 'Email Formatting',
    description: 'How submitted fields become a clean notification email.',
    keywords: 'fields labels ordering empty format subject reference',
  },
  {
    id: 'domain-locking',
    section: 'Form Behavior',
    title: 'Domain Locking',
    description: 'Restrict where submissions can come from.',
    keywords: 'allowed domains origin referer security wildcard',
  },
  {
    id: 'ai-triage',
    section: 'Form Behavior',
    title: 'AI Spam & Intent Triage',
    description: 'Opt-in spam filtering, intent tags, and reply drafts.',
    keywords: 'ai spam intent gemini reply draft triage',
  },
  {
    id: 'inbox-submissions',
    section: 'Dashboard',
    title: 'Inbox & Submissions',
    description: 'Browse received submissions, spam, and test emails.',
    keywords: 'inbox submissions spam unread export',
  },
  {
    id: 'leads-pipeline',
    section: 'Dashboard',
    title: 'Leads Pipeline',
    description: 'Track enquiries through stages, notes, and follow-ups.',
    keywords: 'leads pipeline stage notes follow up csv track',
  },
  {
    id: 'ai-agents',
    section: 'Dashboard',
    title: 'AI Coding Agents',
    description: 'Let Cursor, Claude Code, or any assistant wire your forms.',
    keywords: 'ai prompt llms.txt cursor claude codex gemini agent',
  },
  {
    id: 'mcp-server',
    section: 'Integrations',
    title: 'MCP Server',
    description: 'Connect Claude, Cursor, and other MCP clients to your Mailey account.',
    keywords: 'mcp model context protocol api tools agent claude cursor json-rpc server',
  },
  {
    id: 'troubleshooting',
    section: 'Help',
    title: 'Troubleshooting',
    description: 'Common issues and how to fix them.',
    keywords: 'error 401 403 429 not sending verification domain resend',
  },
  {
    id: 'faq',
    section: 'Help',
    title: 'FAQ',
    description: 'Frequently asked questions about Mailey.',
    keywords: 'pricing quota free privacy storage test emails delete',
  },
]

const SECTION_ORDER = [
  'Getting Started',
  'Form Behavior',
  'Dashboard',
  'Integrations',
  'Help',
]

const SECTIONS = SECTION_ORDER.map((section) => ({
  section,
  pages: DOC_PAGES.filter((page) => page.section === section),
}))

const QUICK_START_FORM = (endpoint: string, publicKey: string) => `<form action="${endpoint}" method="POST">
  <input type="hidden" name="accessKey" value="${publicKey}" />
  <input type="hidden" name="_gotcha" value="" />

  <input type="text" name="name" placeholder="Your name" required />
  <input type="email" name="email" placeholder="you@example.com" required />
  <textarea name="message" placeholder="Your message" required></textarea>
  <button type="submit">Send</button>
</form>`

function InlineCode({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-800">
      {children}
    </code>
  )
}

function Callout({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warning' | 'success'
  title: string
  children: React.ReactNode
}) {
  const tones = {
    info: 'border-sky-200 bg-sky-50/70 text-sky-900',
    warning: 'border-amber-200 bg-amber-50/70 text-amber-900',
    success: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
  }
  return (
    <div className={`rounded-xl border px-4 py-3.5 text-xs leading-relaxed ${tones[tone]}`}>
      <p className="font-semibold">{title}</p>
      <div className="mt-1.5 space-y-2 opacity-90">{children}</div>
    </div>
  )
}

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-10 border-b border-slate-100 pb-2 text-lg font-bold tracking-tight text-slate-900">
      {children}
    </h2>
  )
}

function H3({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mt-6 text-sm font-bold tracking-tight text-slate-900">
      {children}
    </h3>
  )
}

function P({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-3 text-sm leading-7 text-slate-600">{children}</p>
  )
}

function DocTable({
  headers,
  rows,
}: {
  headers: string[]
  rows: React.ReactNode[][]
}) {
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full min-w-[520px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {headers.map((header) => (
              <th key={header} className="px-4 py-3 font-semibold">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-slate-700">
          {rows.map((row, idx) => (
            <tr key={idx}>
              {row.map((cell, cellIdx) => (
                <td
                  key={cellIdx}
                  className={`px-4 py-3 align-top leading-relaxed ${
                    cellIdx === 0 ? 'font-mono font-semibold text-slate-900' : ''
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function DocsView({
  keys,
  onOpenForms,
  openFormsLabel = 'Open forms',
}: DocsViewProps) {
  const [selectedKeyId, setSelectedKeyId] = useState('')
  const [activePageId, setActivePageId] = useState('introduction')
  const [query, setQuery] = useState('')
  const [snippetTab, setSnippetTab] = useState<SnippetId>('html')
  const [copied, setCopied] = useState(false)

  const selectedKey =
    keys.find((k) => k.id === selectedKeyId) ??
    keys.find((k) => k.is_active) ??
    keys[0] ??
    null

  const publicKey = selectedKey?.public_key ?? 'ml_live_your_public_key'
  const endpoint = `${API_BASE_URL}/submit`
  const snippetInput = {
    endpoint,
    publicKey,
    label: selectedKey?.label ?? 'Contact',
  }

  const activePage =
    DOC_PAGES.find((page) => page.id === activePageId) ?? DOC_PAGES[0]
  const activeIndex = DOC_PAGES.findIndex((page) => page.id === activePage.id)
  const previousPage = activeIndex > 0 ? DOC_PAGES[activeIndex - 1] : null
  const nextPage =
    activeIndex < DOC_PAGES.length - 1 ? DOC_PAGES[activeIndex + 1] : null

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return SECTIONS
    return SECTIONS.map((group) => ({
      section: group.section,
      pages: group.pages.filter((page) =>
        [page.title, page.description, page.keywords, page.section]
          .join(' ')
          .toLowerCase()
          .includes(q),
      ),
    })).filter((group) => group.pages.length > 0)
  }, [query])

  const snippetOption = getSnippetOption(snippetTab)
  const activeSnippet = buildSnippet(snippetOption.id, snippetInput)

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // clipboard unavailable
    }
  }

  const goToPage = (id: string) => {
    setActivePageId(id)
    setQuery('')
  }

  const renderPage = () => {
    switch (activePage.id) {
      case 'introduction':
        return (
          <>
            <P>
              Mailey is a form-to-email backend for static sites and modern web
              apps. Point any HTML form or <InlineCode>fetch()</InlineCode> call
              at <InlineCode>POST {endpoint}</InlineCode> with your public{' '}
              <InlineCode>ml_live_...</InlineCode> access key, and every
              submission is validated, spam-filtered, formatted, and emailed to
              your verified inbox — no backend code, server, or database to
              manage on your site.
            </P>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                {
                  title: 'Zero backend',
                  body: 'Your site stays static. One POST endpoint handles validation, delivery, and redirects.',
                },
                {
                  title: 'Spam protection',
                  body: 'Honeypot traps, domain locking, rate limits, and optional AI triage with fail-open delivery.',
                },
                {
                  title: 'Built for any stack',
                  body: 'HTML, React, Next.js, Vue, Nuxt, Svelte, Astro, Hugo, Webflow, and more.',
                },
                {
                  title: 'Inbox + Leads',
                  body: 'Every submission appears in your dashboard Inbox, and can become a tracked Lead.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <h3 className="text-sm font-bold text-slate-900">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    {card.body}
                  </p>
                </div>
              ))}
            </div>

            <H2>How it works</H2>
            <ol className="mt-4 space-y-3">
              {[
                'Create a form in the dashboard — Mailey mints a public access key and recipient inbox.',
                'Embed the endpoint and access key in your HTML or JavaScript form.',
                'A visitor submits the form; Mailey validates the request, domain lock, quota, and honeypot.',
                'The submission is formatted into a clean email and delivered to your inbox.',
                'Optionally view it in the dashboard Inbox, track it as a Lead, or let AI triage tag and draft replies.',
              ].map((step, index) => (
                <li key={step} className="flex gap-3 text-sm leading-6 text-slate-600">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] font-semibold text-white">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            <Callout title="Start here">
              <p>
                Have a form ready? Jump to{' '}
                <button
                  type="button"
                  onClick={() => goToPage('quick-start')}
                  className="font-semibold underline underline-offset-2"
                >
                  Quick Start
                </button>{' '}
                to send your first submission, or copy a framework snippet from{' '}
                <button
                  type="button"
                  onClick={() => goToPage('installation')}
                  className="font-semibold underline underline-offset-2"
                >
                  Installation
                </button>
                .
              </p>
            </Callout>
          </>
        )

      case 'quick-start':
        return (
          <>
            <P>
              This guide gets a working form sending email to your inbox in under
              two minutes. You need a Mailey account and a form (the starter key,
              or any form you created).
            </P>

            <H2>1. Pick a form key</H2>
            <P>
              Every form has a public access key like{' '}
              <InlineCode>{publicKey}</InlineCode>. Use the selector in the top
              bar to preview snippets with your own key. The key is safe to
              include in client-side HTML.
            </P>

            <H2>2. Add the form</H2>
            <P>
              Paste this form into any HTML page. Bootstrap, Tailwind, Hugo,
              Gatsby, Webflow, and other tools work fine — only the field names
              and endpoint matter.
            </P>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={QUICK_START_FORM(endpoint, publicKey)}
                language="html"
                className="p-5"
              />
            </div>

            <H2>3. Submit a test</H2>
            <P>
              Open the page, fill the form, and press Send. A browser form post
              redirects to Mailey&apos;s <InlineCode>/success</InlineCode> page
              by default (or your <InlineCode>redirectTo</InlineCode> URL) and
              delivers the notification email.
            </P>
            <P>
              You can also click <strong>Send test submission</strong> on a form
              in the dashboard. Test emails are clearly marked{' '}
              <InlineCode>[TEST]</InlineCode>, use the same formatting as live
              submissions, and are not saved to Inbox or Leads.
            </P>

            <Callout tone="success" title="Prefer a framework snippet?">
              <p>
                Choose HTML, React, Next.js, Vue, Nuxt, Svelte, Astro, fetch(),
                or cURL on the{' '}
                <button
                  type="button"
                  onClick={() => goToPage('installation')}
                  className="font-semibold underline underline-offset-2"
                >
                  Installation &amp; Snippets
                </button>{' '}
                page.
              </p>
            </Callout>
          </>
        )

      case 'installation':
        return (
          <>
            <P>
              Copy a ready-to-use snippet for your stack. Every example sends the
              required <InlineCode>accessKey</InlineCode> and hidden honeypot,
              validates the response, and handles success and error states. The
              selected form key is used automatically.
            </P>

            <div className="mt-5 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 code-surface shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
                <div
                  role="group"
                  aria-label="Documentation code format"
                  className="flex flex-wrap items-center gap-1"
                >
                  {SNIPPET_OPTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={snippetTab === item.id}
                      onClick={() => setSnippetTab(item.id)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                        snippetTab === item.id
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void copySnippet()}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <CodeBlock
                code={activeSnippet}
                language={snippetOption.language}
                className="p-5"
              />
            </div>

            <H2>Framework notes</H2>
            <DocTable
              headers={['Stack', 'Approach']}
              rows={[
                ['React / Next.js', 'Client component using fetch() with JSON and Accept: application/json.'],
                ['Vue / Nuxt', 'SFC with a submit handler and reactive status. Nuxt can use $fetch().'],
                ['Svelte', 'Component submit handler with progressive enhancement; reset on success.'],
                ['Astro', 'Static form plus a scoped <script> handler for AJAX submission.'],
                ['HTML / site builders', 'Native form POST with hidden accessKey; no JavaScript required.'],
              ]}
            />

            <H2>Request shape</H2>
            <P>
              Mailey accepts <InlineCode>application/json</InlineCode>,{' '}
              <InlineCode>application/x-www-form-urlencoded</InlineCode>, and{' '}
              <InlineCode>multipart/form-data</InlineCode> bodies up to 128 KB.
            </P>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`POST ${endpoint}
Content-Type: application/json
Accept: application/json

{
  "accessKey": "${publicKey}",
  "name": "Jane Doe",
  "email": "jane@example.com",
  "message": "Hello from my site"
}`}
                language="js"
                className="p-5"
              />
            </div>
          </>
        )

      case 'magic-fields':
        return (
          <>
            <P>
              Special field names are parsed by Mailey instead of appearing as
              normal rows in the email. They let you customize subjects,
              redirects, Reply-To, and anti-spam behavior without changing your
              backend.
            </P>

            <DocTable
              headers={['Field', 'Required', 'Behavior']}
              rows={[
                [
                  'accessKey',
                  'Yes',
                  'Public ml_live_... key identifying which form receives the submission.',
                ],
                [
                  'subject',
                  'No',
                  'Customizes the notification subject. A unique reference is appended automatically to prevent inbox threading.',
                ],
                [
                  'redirectTo',
                  'No',
                  'HTTP(S) URL for a 302 redirect after a browser form POST. Must match allowed domains when domain locking is enabled.',
                ],
                [
                  'replyTo / email',
                  'No',
                  'Validated sender email used as the outbound Reply-To header and shown as the Email row.',
                ],
                [
                  '_gotcha / honeypot',
                  'No',
                  'Hidden anti-spam trap. If filled, Mailey silently returns success without email or quota use.',
                ],
              ]}
            />

            <H2>Magic field examples</H2>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`<input type="hidden" name="subject" value="Project inquiry" />
<input type="hidden" name="redirectTo" value="https://example.com/thank-you" />
<input type="hidden" name="replyTo" value="visitor@example.com" />
<input type="text" name="_gotcha" style="display:none" tabindex="-1" autocomplete="off" />`}
                language="html"
                className="p-5"
              />
            </div>

            <Callout tone="warning" title="Avoid reserving ordinary fields">
              <p>
                Don&apos;t name a regular form field <InlineCode>subject</InlineCode>,{' '}
                <InlineCode>redirectTo</InlineCode>, <InlineCode>replyTo</InlineCode>,{' '}
                <InlineCode>accessKey</InlineCode>, or <InlineCode>_gotcha</InlineCode>{' '}
                unless you intend to use its magic behavior. Use clear field names
                like <InlineCode>project_subject</InlineCode> instead.
              </p>
            </Callout>
          </>
        )

      case 'http-responses':
        return (
          <>
            <P>
              Send <InlineCode>Accept: application/json</InlineCode> for JSON
              responses. Standard HTML form posts receive a 302 redirect to{' '}
              <InlineCode>redirectTo</InlineCode> or Mailey&apos;s hosted{' '}
              <InlineCode>/success</InlineCode> page, or a friendly HTML error
              page.
            </P>

            <H2>Response codes</H2>
            <DocTable
              headers={['Status', 'Meaning']}
              rows={[
                [
                  '200',
                  'Submission accepted and dispatched (JSON success envelope).',
                ],
                [
                  '302',
                  'Browser form submission accepted — redirect to redirectTo or /success.',
                ],
                [
                  '400',
                  'Malformed payload, missing accessKey, invalid reply email, or invalid redirectTo URL.',
                ],
                ['401', 'Unknown accessKey.'],
                [
                  '403',
                  'Form paused, owner email unverified, or Origin blocked by allowed domains.',
                ],
                ['413', 'Request body exceeds the 128 KB limit.'],
                [
                  '429',
                  'IP/key rate limit exceeded or the account\'s 30-day monthly quota reached.',
                ],
                [
                  '502',
                  'Transient mail provider error — the quota slot is rolled back automatically.',
                ],
              ]}
            />

            <H2>JSON envelopes</H2>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`// Success
{ "success": true, "message": "Form submitted successfully." }

// Error
{ "success": false, "error": "Missing accessKey field." }`}
                language="js"
                className="p-5"
              />
            </div>
          </>
        )

      case 'email-format':
        return (
          <>
            <P>
              Once a submission passes validation, Mailey formats it into a
              clean, dark-themed notification email with the Mailey logo, a
              reference code, and a readable field layout.
            </P>

            <H2>Field formatting</H2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>
                Field keys are humanized: <InlineCode>full_name</InlineCode>{' '}
                becomes <strong>Full Name</strong>,{' '}
                <InlineCode>yourEmail</InlineCode> becomes <strong>Your Email</strong>.
              </li>
              <li>
                Fields are ordered for readability: Name, Email, Phone, Company,
                custom fields, then Message.
              </li>
              <li>Empty fields are skipped instead of rendering blank rows.</li>
              <li>
                Values are HTML-escaped and long content wraps safely inside the
                email card.
              </li>
              <li>
                The visitor&apos;s email becomes the Reply-To header and is shown
                in the email body.
              </li>
            </ul>

            <H2>Subject lines</H2>
            <P>
              Without a <InlineCode>subject</InlineCode> field, Mailey derives a
              descriptive subject such as{' '}
              <InlineCode>New submission from Jane Doe — Contact Form</InlineCode>.
              Every subject ends with a unique reference whose prefix comes
              from the form name, like{' '}
              <InlineCode>#CF-7F3A9C2D</InlineCode> for a &quot;Contact form&quot;,
              so Gmail and other clients don&apos;t collapse separate submissions
              into one conversation.
            </P>

            <H2>Email footer</H2>
            <P>
              The footer includes Reply-To, source host, optional AI intent, and a
              test-only notice for dashboard test emails. Test emails use the same
              layout and reference format but are never stored in Inbox or Leads.
            </P>
          </>
        )

      case 'domain-locking':
        return (
          <>
            <P>
              Domain locking prevents other websites from using your public access
              key to send submissions through your form. Add allowed domains in a
              form&apos;s <strong>Settings</strong>.
            </P>

            <H2>How it works</H2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>
                Mailey reads the browser <InlineCode>Origin</InlineCode> or{' '}
                <InlineCode>Referer</InlineCode> header.
              </li>
              <li>
                If the host doesn&apos;t match an allowed domain, the submission is
                rejected with <InlineCode>403</InlineCode>.
              </li>
              <li>
                Wildcards are supported: <InlineCode>example.com</InlineCode> and{' '}
                <InlineCode>*.example.com</InlineCode>.
              </li>
              <li>
                Leave the list empty to allow any domain. Requests with no
                Origin/Referer (server-side, curl) don&apos;t match a locked list.
              </li>
            </ul>

            <Callout tone="warning" title="Test locally with a domain lock">
              <p>
                Local previews on <InlineCode>localhost</InlineCode> are blocked if
                a form is locked to your production domain. Temporarily add{' '}
                <InlineCode>localhost</InlineCode> or use the dashboard test
                button, which bypasses domain checks.
              </p>
            </Callout>

            <H2>Redirect safety</H2>
            <P>
              When domain locking is enabled, <InlineCode>redirectTo</InlineCode>{' '}
              URLs must also remain on an allowed domain. This prevents open
              redirect abuse.
            </P>
          </>
        )

      case 'ai-triage':
        return (
          <>
            <P>
              AI triage is an opt-in per-form feature that classifies submissions
              before delivery. It runs inside a strict 1.5 second timeout and is
              fail-open: if the AI provider is slow or unavailable, the submission
              still delivers normally.
            </P>

            <H2>What it does</H2>
            <DocTable
              headers={['Output', 'Behavior']}
              rows={[
                [
                  'Spam detection',
                  'Clearly spammy submissions are moved to the Spam folder without sending email or consuming quota.',
                ],
                [
                  'Intent tag',
                  'Adds a short tag like 🔥 Lead or 💬 Support to the subject and inbox row.',
                ],
                [
                  'Reply draft',
                  'Includes a suggested 2–3 sentence reply and an “Open Draft Reply” mailto button in the email.',
                ],
              ]}
            />

            <H2>Enable it</H2>
            <P>
              Turn on <strong>AI Spam &amp; Intent Triage</strong> when creating a
              form or later in the form&apos;s Settings. No configuration is
              required on the visitor&apos;s side. Spam submissions never burn
              your monthly delivery quota.
            </P>

            <Callout tone="info" title="Fail-open by design">
              <p>
                AI never blocks delivery. Timeouts, rate limits, and provider
                errors fall back to standard email dispatch and are logged for the
                form owner.
              </p>
            </Callout>
          </>
        )

      case 'inbox-submissions':
        return (
          <>
            <P>
              The dashboard Inbox stores every non-honeypot submission for your
              forms so you can read, search, and manage enquiries without digging
              through email.
            </P>

            <H2>Folders and filters</H2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>
                <strong>Inbox</strong> — normal submissions; unread items are bold.
              </li>
              <li>
                <strong>Spam</strong> — submissions flagged by AI triage, kept out
                of the lead queue.
              </li>
              <li>
                <strong>All</strong> — everything across folders.
              </li>
              <li>
                Filter by form, mark read/unread, mark spam/not spam, delete, or
                export visible submissions as CSV.
              </li>
            </ul>

            <H2>Reading a submission</H2>
            <P>
              Select a message to see full sender metadata, source host, timestamp,
              humanized fields, and any AI reply draft. The Reply button opens your
              email client with a pre-filled subject and draft.
            </P>

            <H2>Test vs live emails</H2>
            <Callout title="Test emails are not saved">
              <p>
                Dashboard test emails are marked <InlineCode>[TEST]</InlineCode>{' '}
                and aren&apos;t stored in Inbox or Leads. Only real form
                submissions appear here.
              </p>
            </Callout>
          </>
        )

      case 'leads-pipeline':
        return (
          <>
            <P>
              Leads turn incoming enquiries into a lightweight follow-up pipeline.
              Every lead links back to its original submission in Inbox.
            </P>

            <H2>How leads are created</H2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>
                <strong>Automatically</strong> when a form&apos;s “Track new
                enquiries automatically” setting is enabled.
              </li>
              <li>
                <strong>Manually</strong> from the “Preview your enquiries” panel
                on the Leads page — click any untracked submission to preview its
                full contents, then choose <strong>Track as lead</strong>.
              </li>
              <li>
                Only non-spam submissions can become leads; each submission can
                only be tracked once.
              </li>
            </ul>

            <H2>Stages, notes, and follow-ups</H2>
            <P>
              Leads flow through <InlineCode>New</InlineCode>,{' '}
              <InlineCode>Contacted</InlineCode>,{' '}
              <InlineCode>Qualified</InlineCode>, <InlineCode>Won</InlineCode>,
              and <InlineCode>Lost</InlineCode>. Open a lead to add notes and a
              next follow-up date. The “Needs attention” filter shows new leads and
              overdue follow-ups. Switch between List and Pipeline views or export
              leads as CSV.
            </P>

            <H2>Tracking a submission</H2>
            <P>
              The preview panel shows all untracked non-spam enquiries across all
              forms (or a single form), 20 at a time. Clicking a row previews the
              full message; tracking immediately opens the lead details modal so
              you can set stage, notes, and follow-up without extra clicks.
            </P>

            <Callout tone="info" title="Find full contents on tracked leads">
              <p>
                The Leads list has a <strong>Preview</strong> action for tracked
                leads and the <strong>Details</strong> modal shows all submitted
                fields, source host, AI badge, and reply draft alongside stage and
                notes.
              </p>
            </Callout>
          </>
        )

      case 'ai-agents':
        return (
          <>
            <P>
              Mailey works with AI coding agents like Cursor, Claude Code, Codex,
              Windsurf, and Gemini CLI. Each form has a ready-made prompt containing
              everything an agent needs to wire the form into your codebase.
            </P>

            <H2>Copy AI prompt</H2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>Open a form in the dashboard.</li>
              <li>
                Click <strong>Copy AI prompt</strong> in the header or the setup
                card.
              </li>
              <li>
                Paste it into your coding agent. The prompt includes the endpoint,
                public key, recipient, allowed domains, AI/lead settings, field
                contract, response handling, and a verify checklist.
              </li>
            </ol>

            <H2>What the prompt includes</H2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>Form name, endpoint URL, and public access key</li>
              <li>Recipient email and domain-lock rules</li>
              <li>AI triage and auto-track-leads behavior</li>
              <li>Required fields, honeypot, magic fields, and field formatting rules</li>
              <li>Response shapes and error handling guidance</li>
              <li>Instructions to preserve the site&apos;s styling and accessibility</li>
            </ul>

            <Callout tone="success" title="Agent access page">
              <p>
                The Agent access section in the sidebar lets you copy the same
                detailed prompt for any form, works with Cursor, Claude Code,
                Windsurf, and Gemini CLI.
              </p>
            </Callout>

            <Callout tone="info" title="Want the agent to manage Mailey directly?">
              <p>
                Connect the{' '}
                <button
                  type="button"
                  onClick={() => goToPage('mcp-server')}
                  className="font-semibold underline underline-offset-2"
                >
                  Mailey MCP Server
                </button>{' '}
                to your MCP client so it can list forms, read submissions, and
                manage leads using your account.
              </p>
            </Callout>
          </>
        )

      case 'mcp-server':
        return (
          <>
            <P>
              Mailey runs a hosted{' '}
              <strong>Model Context Protocol (MCP)</strong> server over Streamable
              HTTP. Connect Claude Code, Claude Desktop, Cursor, or any MCP client
              to let an AI agent read and manage your forms, submissions, and leads
              using your Mailey account.
            </P>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Endpoint
                </p>
                <code className="mt-1 block font-mono text-xs break-all text-slate-900">
                  {endpoint.replace(/\/submit$/, '/mcp')}
                </code>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Transport &amp; auth
                </p>
                <p className="mt-1 text-xs text-slate-700">
                  Streamable HTTP (JSON-RPC 2.0) ·{' '}
                  <code className="font-mono">Authorization: Bearer &lt;token&gt;</code>
                </p>
              </div>
            </div>

            <H2>1. Create a scoped API token</H2>
            <P>
              Go to <strong>Agent access → API tokens</strong> in the dashboard
              and create a token. Pick the smallest scope your agent needs — the
              plaintext <code className="font-mono text-xs">ml_tok_...</code> value
              is shown only once, so copy it into your MCP client&apos;s config
              immediately. Only its SHA-256 hash is stored server-side.
            </P>
            <DocTable
              headers={['Scope', 'Can do', 'Cannot do']}
              rows={[
                [
                  'read',
                  'List forms, submissions, and leads; inspect account.',
                  'Create, update, track, rotate, or delete anything.',
                ],
                [
                  'write',
                  'Everything in read, plus create/update forms, mark submissions, track leads, and update lead stage/notes/follow-up.',
                  'Rotate keys or delete forms, submissions, or leads.',
                ],
                [
                  'manage',
                  'Everything in write, plus rotate form keys and delete forms/submissions/leads.',
                  'Destructive calls still require confirm_destructive=true.',
                ],
              ]}
            />
            <P>
              You can also create tokens programmatically while signed in:
            </P>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`# Dashboard session cookie is used automatically in the browser.
# From curl, pass your login token as a Bearer header:
curl -X POST "${API_BASE_URL}/api/v1/api-tokens" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <session-jwt>" \
  -d '{"name":"Cursor — read only","scope":"read","expires_in_days":90}'

# Response (token shown once):
# { "success": true, "token": "ml_tok_...", "api_token": { "scope": "read", ... } }

# Revoke anytime:
curl -X DELETE "${API_BASE_URL}/api/v1/api-tokens/<token-id>" \
  -H "Authorization: Bearer <session-jwt>"`}
                language="bash"
                className="p-5"
              />
            </div>
            <Callout tone="warning" title="Keep this token secret">
              <p>
                An API token grants access according to its scope, unlike the
                public <code className="font-mono">ml_live_...</code> form access
                key. Store it in your MCP client&apos;s environment or secrets
                config and never ship it in client-side code. Revoke tokens from
                Agent access if a client is decommissioned or compromised.
                Dashboard session JWTs (7-day login tokens) still work on /mcp
                temporarily for backwards compatibility and are treated as{' '}
                <code className="font-mono">manage</code> scope — prefer scoped
                API tokens for agents.
              </p>
            </Callout>

            <H2>Destructive tools need explicit confirmation</H2>
            <P>
              Even with a <code className="font-mono text-xs">manage</code> token,
              <code className="font-mono text-xs"> delete_form</code>,{' '}
              <code className="font-mono text-xs">delete_submission</code>,{' '}
              <code className="font-mono text-xs">delete_lead</code>, and{' '}
              <code className="font-mono text-xs">rotate_form_key</code> require{' '}
              <code className="font-mono text-xs">confirm_destructive: true</code>{' '}
              in their arguments. Without it the call fails with an error and
              changes nothing — agents should ask you first, then re-call with the
              flag.
            </P>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`// First call (no confirmation) → error, nothing deleted:
{ "name": "delete_lead", "arguments": { "lead_id": "…" } }

// After the user approves, re-call with confirmation:
{ "name": "delete_lead",
  "arguments": { "lead_id": "…", "confirm_destructive": true } }`}
                language="js"
                className="p-5"
              />
            </div>

            <H2>2. Connect your MCP client</H2>
            <H3>Claude Code / CLI</H3>
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`claude mcp add --transport http mailey ${endpoint.replace(/\/submit$/, '/mcp')} \\
  --header "Authorization: Bearer <your-token>"`}
                language="bash"
                className="p-5"
              />
            </div>

            <H3>Cursor / Claude Desktop (JSON config)</H3>
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`{
  "mcpServers": {
    "mailey": {
      "url": "${endpoint.replace(/\/submit$/, '/mcp')}",
      "headers": {
        "Authorization": "Bearer <your-token>"
      }
    }
  }
}`}
                language="js"
                className="p-5"
              />
            </div>

            <H3>Stdio-only MCP clients</H3>
            <P>
              If your client only supports stdio servers, bridge it with{' '}
              <code className="font-mono text-xs">mcp-remote</code>:
            </P>
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`npx -y mcp-remote ${endpoint.replace(/\/submit$/, '/mcp')} \\
  --header "Authorization: Bearer <your-token>"`}
                language="bash"
                className="p-5"
              />
            </div>

            <H2>3. Available tools</H2>
            <P>
              The MCP server exposes these tools. Write tools act on the
              authenticated user&apos;s own data only. Destructive tools delete
              records permanently.
            </P>
            <DocTable
              headers={['Tool', 'What it does']}
              rows={[
                ['get_account', 'Read account profile, plan, verification status, and email preferences.'],
                ['list_forms', 'List all forms with public keys, recipient email, domains, quota, and settings.'],
                ['get_form', 'Fetch one form by key_id.'],
                ['create_form', 'Create a form with label, allowed domains, AI triage, and auto-track leads.'],
                ['update_form', 'Rename a form, change domains, toggle AI/leads, or pause/resume it.'],
                ['rotate_form_key', 'Generate a new public access key for a form.'],
                ['delete_form', 'Permanently delete a form. Destructive.'],
                ['list_submissions', 'List Inbox/Spam/All submissions with fields, AI data, and counts.'],
                ['update_submission', 'Mark a submission read/unread or spam/not spam.'],
                ['delete_submission', 'Permanently delete a submission. Destructive.'],
                ['list_leads', 'List leads with stages, notes, follow-ups, fields, and source/AI data.'],
                ['list_untracked_submissions', 'List non-spam submissions not yet tracked as leads (paginated).'],
                ['track_submission_as_lead', 'Promote a submission into the Leads pipeline.'],
                ['update_lead', 'Update stage, notes, or next follow-up date (YYYY-MM-DD / RFC3339).'],
                ['delete_lead', 'Remove a lead without deleting its Inbox submission. Destructive.'],
              ]}
            />

            <H2>Protocol &amp; example request</H2>
            <P>
              The endpoint supports MCP <code className="font-mono">initialize</code>,{' '}
              <code className="font-mono">ping</code>,{' '}
              <code className="font-mono">tools/list</code>, and{' '}
              <code className="font-mono">tools/call</code> over POST,
              JSON-RPC 2.0. Notifications return <code className="font-mono">202 Accepted</code>;
              no session header is required (stateless).
            </P>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 code-surface">
              <CodeBlock
                code={`curl -X POST "${endpoint.replace(/\/submit$/, '/mcp')}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -H "Authorization: Bearer $MAILEY_TOKEN" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "list_leads",
      "arguments": { "filter": "needs_attention" }
    }
  }'`}
                language="bash"
                className="p-5"
              />
            </div>

            <H2>Try these agent workflows</H2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>&ldquo;Show me new leads that need attention and summarize each one.&rdquo;</li>
              <li>&ldquo;Create a Contact Form with AI triage and auto-track leads enabled.&rdquo;</li>
              <li>&ldquo;Mark the latest spam submission as spam and give me the remaining inbox count.&rdquo;</li>
              <li>&ldquo;List untracked enquiries and track the most recent one as a lead.&rdquo;</li>
              <li>&ldquo;Set next follow-up for Alice&apos;s lead to 2026-01-10 and add notes: sent pricing.&rdquo;</li>
            </ul>

            <Callout tone="info" title="Using local development?">
              <p>
                In local dev the endpoint is{' '}
                <code className="font-mono">http://localhost:8080/mcp</code>. Use
                an API token created in Agent access (or a session token from{' '}
                <code className="font-mono">POST /api/v1/auth/login</code>).{' '}
                on the same origin.
              </p>
            </Callout>
          </>
        )

      case 'troubleshooting':
        return (
          <>
            <H2>Emails aren&apos;t arriving</H2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>
                Verify the form owner&apos;s email address in the dashboard;
                unverified owners receive <InlineCode>403</InlineCode> on
                submissions.
              </li>
              <li>
                Check the form status — paused forms reject submissions until
                resumed in Settings.
              </li>
              <li>
                Confirm <InlineCode>RESEND_API_KEY</InlineCode> and{' '}
                <InlineCode>MAIL_FROM</InlineCode> are configured. Until your own
                domain is verified in Resend, use the Resend onboarding sender to
                test.
              </li>
              <li>Check your Spam folder and the Inbox &gt; Spam tab if AI triage is on.</li>
            </ul>

            <H2>403 Forbidden</H2>
            <P>
              Usually one of: the form is paused, the owner email isn&apos;t
              verified, or the request Origin doesn&apos;t match your allowed
              domains. Check the JSON error message for the exact reason.
            </P>

            <H2>429 Too many requests</H2>
            <P>
              You hit the per-IP/key rate limit or your account&apos;s 30-day
              monthly submission quota (250/month on the free plan, shared across
              all forms). Quotas reset lazily after 30 days from the last reset
              date.
            </P>

            <H2>401 Invalid accessKey</H2>
            <P>
              The <InlineCode>accessKey</InlineCode> value is missing, typo&apos;d,
              or belongs to a rotated/deleted key. Copy the current key from the
              form settings.
            </P>

            <H2>Gmail groups emails into one thread</H2>
            <P>
              Mailey already appends a unique reference to each subject and body
              (for example <InlineCode>#CF-7F3A9C2D</InlineCode> for a &quot;Contact
              form&quot;) to prevent conversation grouping. Older emails sent
              before this change may remain grouped.
            </P>
          </>
        )

      case 'faq':
        return (
          <>
            <H3>Is Mailey free?</H3>
            <P>
              Yes — each form includes a monthly delivery quota shown on its detail
              page. Quotas reset every 30 days, and failed dispatches roll back the
              quota slot automatically.
            </P>

            <H3>Do I need a backend or SDK?</H3>
            <P>
              No. A plain HTML form with a hidden accessKey works, or you can use
              fetch() / your framework&apos;s submit handler with JSON.
            </P>

            <H3>Is the access key secret?</H3>
            <P>
              The <InlineCode>ml_live_...</InlineCode> access key is public and
              designed to be embedded in client-side code. Protect your form with
              allowed domains, the honeypot, and rate limits.
            </P>

            <H3>Are submissions stored?</H3>
            <P>
              Submissions are stored so you can read them in Inbox and turn them
              into Leads. You can delete individual submissions or leads from the
              dashboard at any time. Test emails are not stored.
            </P>

            <H3>Can I reply directly to the visitor?</H3>
            <P>
              Yes. If the form includes a valid email field (or replyTo magic
              field), Mailey sets the outbound Reply-To header so hitting Reply in
              your inbox emails the visitor.
            </P>

            <H3>How do I prevent email threading?</H3>
            <P>
              Nothing to do — every notification includes a unique reference code
              in both the subject and body, so each submission appears as a
              separate email.
            </P>

            <H3>Can I use Mailey with multiple websites?</H3>
            <P>
              Yes. Create a form per website or form type. Each has its own access
              key, recipient inbox, domain rules, quota, and Inbox/Leads entries.
            </P>
          </>
        )

      default:
        return null
    }
  }

  return (
    <div className="w-full pb-16">
      {/* Docs top bar */}
      <div className="border-b border-slate-200 pb-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Mailey Documentation
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Guides, references, and examples
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Everything you need to connect any website or app to Mailey — from
              the first form to leads, AI triage, and troubleshooting.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {keys.length > 0 && (
              <label className="flex items-center gap-2 text-xs text-slate-500">
                <span className="visually-hidden">Preview snippets with form</span>
                <select
                  aria-label="Preview snippets with form"
                  value={selectedKey?.id ?? ''}
                  onChange={(e) => setSelectedKeyId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-slate-900"
                >
                  {keys.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              onClick={onOpenForms}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              {openFormsLabel}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-8 lg:flex-row">
        {/* Sidebar */}
        <aside className="w-full shrink-0 lg:w-64">
          <div className="space-y-3 lg:sticky lg:top-6 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto lg:pr-2">
            <div className="relative">
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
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
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search docs..."
                aria-label="Search documentation"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 shadow-2xs focus:border-slate-900"
              />
            </div>

            {/* Mobile page jump */}
            {filteredSections.length > 0 ? (
              <label className="block lg:hidden">
                <span className="visually-hidden">
                  Go to documentation page
                </span>
                <select
                  value={activePage.id}
                  onChange={(e) => goToPage(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-slate-900"
                >
                  {filteredSections.map((group) => (
                    <optgroup key={group.section} label={group.section}>
                      {group.pages.map((page) => (
                        <option key={page.id} value={page.id}>
                          {page.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            ) : (
              <p className="px-2 text-xs text-slate-500 lg:hidden">
                No pages match “{query}”.
              </p>
            )}

            <nav
              aria-label="Documentation navigation"
              className="hidden space-y-5 lg:block"
            >
              {filteredSections.map((group) => (
                <div key={group.section}>
                  <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    {group.section}
                  </p>
                  <ul className="mt-1.5 space-y-0.5">
                    {group.pages.map((page) => {
                      const isActive = page.id === activePage.id
                      return (
                        <li key={page.id}>
                          <button
                            type="button"
                            onClick={() => goToPage(page.id)}
                            aria-current={isActive ? 'page' : undefined}
                            className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                              isActive
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            {page.title}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
              {filteredSections.length === 0 && (
                <p className="px-2 text-xs text-slate-500">
                  No pages match “{query}”.
                </p>
              )}
            </nav>
          </div>
        </aside>

        {/* Article */}
        <article className="min-w-0 flex-1 lg:max-w-3xl">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-400"
          >
            <span>Docs</span>
            <span>/</span>
            <span>{activePage.section}</span>
            <span>/</span>
            <span className="text-slate-600">{activePage.title}</span>
          </nav>

          <header className="mt-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {activePage.title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
              {activePage.description}
            </p>
          </header>

          <div className="mt-2">{renderPage()}</div>

          {/* Prev / next */}
          <nav
            aria-label="Documentation pagination"
            className="mt-12 grid grid-cols-1 gap-3 border-t border-slate-200 pt-5 sm:grid-cols-2"
          >
            {previousPage ? (
              <button
                type="button"
                onClick={() => goToPage(previousPage.id)}
                className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300 hover:bg-slate-50"
              >
                <span className="text-[11px] font-medium text-slate-400">
                  Previous
                </span>
                <span className="mt-1 block text-sm font-semibold text-slate-900 group-hover:underline">
                  {previousPage.title}
                </span>
              </button>
            ) : (
              <span />
            )}
            {nextPage && (
              <button
                type="button"
                onClick={() => goToPage(nextPage.id)}
                className="group rounded-xl border border-slate-200 bg-white p-4 text-right transition hover:border-slate-300 hover:bg-slate-50"
              >
                <span className="text-[11px] font-medium text-slate-400">
                  Next
                </span>
                <span className="mt-1 block text-sm font-semibold text-slate-900 group-hover:underline">
                  {nextPage.title}
                </span>
              </button>
            )}
          </nav>
        </article>
      </div>
    </div>
  )
}
