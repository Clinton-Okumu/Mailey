import type { AccessKey } from './api'

export interface AgentPromptInput {
  endpoint: string
  accessKey: Pick<
    AccessKey,
    | 'label'
    | 'public_key'
    | 'recipient_email'
    | 'allowed_domains'
    | 'ai_enabled'
    | 'auto_track_leads'
    | 'is_active'
  >
}

// Builds a complete, self-contained prompt describing one form so an AI coding
// agent can wire it into any site without asking follow-up questions.
export function buildFormAgentPrompt({
  endpoint,
  accessKey,
}: AgentPromptInput): string {
  const domains = accessKey.allowed_domains.filter((d) => d.trim() !== '')
  const domainRule =
    domains.length > 0
      ? `Domain-locked to: ${domains.join(', ')}. Browser submissions must originate from a page on one of these hosts (Origin/Referer is checked). Localhost, file://, and server-side calls without a matching Origin/Referer will be rejected with 403.`
      : 'Any domain is allowed (no Origin/Referer restriction).'
  const aiRule = accessKey.ai_enabled
    ? 'Enabled. Clearly spammy submissions may be silently dropped without an error to the visitor (still a 200 success response); a detected intent tag may be prefixed to the email subject; the email may include a suggested reply draft.'
    : 'Disabled. Every valid submission is delivered as-is.'
  const leadsRule = accessKey.auto_track_leads
    ? 'Enabled. Non-spam submissions are automatically added to the Mailey Leads pipeline.'
    : 'Disabled. Submissions appear in the Mailey Inbox only.'
  const statusRule = accessKey.is_active
    ? 'Active.'
    : 'Paused — currently no submissions are accepted until resumed in the dashboard. Still wire it as specified so it works once resumed.'

  return `You are wiring the Mailey form "${accessKey.label}" into this project so visitors' submissions are emailed to the owner.

## Form configuration (from Mailey)
- Form name: ${accessKey.label}
- Endpoint: POST ${endpoint}
- Public access key: ${accessKey.public_key}
- Recipient inbox: ${accessKey.recipient_email}
- Allowed domains: ${domainRule}
- AI spam & intent triage: ${aiRule}
- Auto-track Leads: ${leadsRule}
- Form status: ${statusRule}

## Endpoint contract
- The public access key is meant to be embedded in client-side code; it is not a secret. Do not add a server-side Mailey secret or an SDK.
- This works in any frontend stack (plain HTML, React, Next.js, Vue, Nuxt, Svelte, Astro, or vanilla JavaScript) — adapt the example to the project's framework.
- Accepts POST with Content-Type application/json, application/x-www-form-urlencoded, or multipart/form-data (max body 128 KB).
- Required: accessKey=${accessKey.public_key} (hidden input for HTML forms, JSON field for fetch).
- Required anti-spam honeypot: include name="_gotcha" with value "" (e.g. a visually hidden text input with style="display:none" tabindex="-1" autocomplete="off"). Never prefill it.
- Recommended field names: name, email, message.
  - email becomes the email's Reply-To address and is rendered as the "Email" row in the notification.
  - If the UI uses a different email field key, also send replyTo with the validated address. A field named replyTo sets Reply-To without adding an Email row.
  - name is used for the suggested subject and lead name; message is the main body.
- Optional magic fields (processed by the backend and excluded from the field table): subject (overrides the auto-generated subject "New submission from <name> — ${accessKey.label}"), redirectTo (only for non-JSON form posts; must be on an allowed domain), replyTo.
- Any other fields are included in the email table in this order: Name, Email, Phone, Company, custom fields (A–Z), Message. Empty fields are skipped and raw keys are humanized (e.g. full_name -> "Full Name"), so use clear field names.
- JSON success: HTTP 200 with {"success":true,"message":"Form submitted successfully."}. For non-JSON form posts, the endpoint responds 302 to redirectTo or /success.
- Errors: non-2xx responses. With Accept: application/json the body is {"success":false,"error":"..."}; otherwise it is an HTML error page. Handle 400 (invalid input), 401 (bad key), 403 (domain lock / paused / unverified owner), 429 (rate or quota limit), and 5xx gracefully.

## Your task
1. Inspect the project structure, styling, and existing forms. Find the contact/lead/enquiry form (or create one matching the site's design) and keep the site's visual style, labels, validation, and accessibility intact.
2. Wire the form to POST ${endpoint}. Prefer fetch() for React/SPA forms; for static HTML use a real <form action="${endpoint}" method="POST"> containing the hidden accessKey and _gotcha inputs.
3. Send the expected fields using the recommended names, e.g. JSON body:
   {"accessKey":"${accessKey.public_key}","name":"Jane Doe","email":"jane@example.com","message":"Hello"}
   Keep client-side validation, disable the submit button while sending, show an inline success message and aria-live status, and reset the form only after success. Preserve entered values on error and show the returned error text when available.
4. If a form already exists, only replace its submission mechanism; do not redesign unrelated parts of the site. Do not add dependencies, do not invent other endpoints or keys, and do not send real test submissions from the code.
5. Verify with the project's build/typecheck/tests. Report the files you changed and how to try the form manually.
Optional manual test (only if asked to test against the live endpoint):
curl -X POST "${endpoint}" -H "Content-Type: application/json" -H "Accept: application/json" -d '{"accessKey":"${accessKey.public_key}","name":"Jane Doe","email":"jane@example.com","message":"Hello from local test"}'`
}
