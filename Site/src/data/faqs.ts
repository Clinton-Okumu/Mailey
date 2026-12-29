export const FAQS = [
  {
    q: 'Is this service really free?',
    a: 'Yes. Every account includes 250 email deliveries per 30-day period on the free plan, shared across all of your forms, with no credit card required. Quotas reset every 30 days and failed deliveries roll the slot back automatically.',
  },
  {
    q: 'What are the limits of the free plan?',
    a: 'Your account includes 250 submissions per month shared across all forms, a 128 KB request body cap, spam protection, the Inbox, and the Leads pipeline. Create as many forms as you need for your websites.',
  },
  {
    q: 'My Access Key is publicly available. What should I do?',
    a: 'No problem. The ml_live_... access key is not a secret API key — it is a public identifier designed to be embedded in client-side code. Protect your form further with allowed domains, the _gotcha honeypot, and rate limits.',
  },
  {
    q: 'My contact form is not working. What should I do?',
    a: 'Verify the form owner email address in the dashboard, confirm the form is active, check allowed-domain settings if you locked it, and try a test submission. If AI triage is on, check Inbox → Spam. The Docs cover common 401/403/429 fixes.',
  },
  {
    q: 'What does Mailey include?',
    a: 'Clean branded email notifications, Inbox and Leads pipeline, optional AI spam filtering with intent tags and reply drafts, framework snippets for HTML, React, Next.js, Vue, Nuxt, Svelte, Astro and more, plus a hosted MCP server for AI agents.',
  },
  {
    q: 'How does Mailey protect and store submissions?',
    a: 'Submissions travel over HTTPS. Mailey validates requests, applies honeypot traps, domain locking, and rate limits, then stores non-spam submissions in your account for the Inbox and Leads. Dashboard test emails are never stored, and you can delete records at any time.',
  },
  {
    q: 'How does Mailey handle personal data and privacy?',
    a: "We don't sell personal data. You control the data your forms collect; Mailey processes it only to deliver and store your submissions. Delete individual submissions or your whole account from the dashboard whenever you want.",
  },
]
