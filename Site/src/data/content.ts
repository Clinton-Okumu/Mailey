import { ENDPOINT } from '../lib/config'

export const STATS = [
  { value: '250', label: 'Free submissions / month' },
  { value: '0', label: 'Backend code needed' },
  { value: '1.5s', label: 'AI triage timeout' },
  { value: '10+', label: 'Framework snippets' },
]

export const TECHNOLOGIES = [
  { name: 'HTML5', src: '/tech/html5.svg' },
  { name: 'JavaScript', src: '/tech/javascript.svg' },
  { name: 'Bootstrap', src: '/tech/bootstrap.svg' },
  { name: 'Tailwind CSS', src: '/tech/tailwindcss.svg' },
  { name: 'React', src: '/tech/react.svg' },
  { name: 'Next.js', src: '/tech/nextdotjs.svg' },
  { name: 'Astro', src: '/tech/astro.svg' },
  { name: 'Gatsby', src: '/tech/gatsby.svg' },
  { name: 'Vue.js', src: '/tech/vuedotjs.svg' },
  { name: 'Nuxt', src: '/tech/nuxt.svg' },
  { name: 'Framer', src: '/tech/framer.svg' },
  { name: 'Hugo', src: '/tech/hugo.svg' },
  { name: 'Svelte', src: '/tech/svelte.svg' },
  { name: 'Webflow', src: '/tech/webflow.svg' },
]

export const FEATURES = [
  {
    title: 'No Backend Code',
    body: 'You already know! Setting up a form is a pain. Mailey works without any server or backend code like PHP.',
    icon: 'M8 7l-4 5 4 5M16 7l4 5-4 5M13.5 5l-3 14',
  },
  {
    title: 'Secure Storage',
    body: 'Receive submissions by email and keep them in your dashboard Inbox and Leads pipeline. Test emails are never stored.',
    icon: 'M5 7c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3Zm0 0v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7m-14 5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5',
  },
  {
    title: 'Secure & Encrypted',
    body: 'All form submissions are transmitted over HTTPS. Validation, size limits, and domain locking protect your endpoint.',
    icon: 'M12 3l7 3v5c0 4.7-3.1 8.1-7 10-3.9-1.9-7-5.3-7-10V6l7-3Zm-3 9 2 2 4-4',
  },
  {
    title: 'Design without Limits',
    body: 'Mailey is an API-based form backend. We seamlessly integrate with any custom design or style.',
    icon: 'M12 3l1.7 4.6L18 9l-4.3 1.4L12 15l-1.7-4.6L6 9l4.3-1.4L12 3ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z',
  },
  {
    title: 'Built to Stay Up',
    body: 'A tiny Go server and PostgreSQL keep delivery fast, with automatic quota rollback if the mail provider has a transient error.',
    icon: 'M7 18a4 4 0 0 1-.7-7.9A5.5 5.5 0 0 1 17 9.5a3.5 3.5 0 0 1 .5 7H7Z',
  },
  {
    title: 'Privacy Controls',
    body: "We don't sell personal data. Submissions stay in your account — delete individual records or your whole account at any time.",
    icon: 'M6 11V8a6 6 0 1 1 12 0v3M5 11h14v9H5zM12 15v2',
  },
]

export const FEATURES_PAGE = [
  ...FEATURES,
  {
    title: 'Custom Redirect After Submission',
    body: 'There is no lock-in redirection. Use any allowed URL for form redirection after submission — Mailey sends the visitor back to your site.',
    icon: 'M4 12h13M12 6l6 6-6 6',
  },
  {
    title: 'AI Reply Drafts',
    body: 'Opt-in AI triage attaches an intent tag, a suggested reply, and a mailto draft to notification emails. It fails open with a strict 1.5s timeout.',
    icon: 'M8 4h8v4h3v9H5V8h3V4Zm-1 7v3m10-3v3M9 15h6',
  },
  {
    title: 'Domain Locking',
    body: 'Restrict submissions by Origin/Referer hostname — restrict the public key to your website and reject requests from other sites.',
    icon: 'M12 3l7 3v5c0 4.7-3.1 8.1-7 10-3.9-1.9-7-5.3-7-10V6l7-3Zm-2.5 8.5h5v4h-5zM10.5 11.5V10a1.5 1.5 0 0 1 3 0v1.5',
  },
  {
    title: 'Connect Apps with Webhooks',
    body: 'Every submission lands in your Inbox and can be tracked as a Lead with stages, notes, and follow-ups — export your pipeline as CSV anytime.',
    icon: 'M4 6h16v12H4zM4 13h5l1.5 2h3L15 13h5',
  },
  {
    title: 'Minimal Email Branding',
    body: 'Notifications stay clean and readable: Mailey logo, reference code, humanized field labels, Reply-To, and a clear footer — no clutter.',
    icon: 'M4 6h16v12H4zM4 7l8 6 8-6',
  },
  {
    title: 'AI Coding Agent Support',
    body: 'Copy a per-form prompt for Cursor, Claude Code, or any coding agent, or connect the hosted MCP server with scoped API tokens.',
    icon: 'M9 8l-4 4 4 4M15 8l4 4-4 4',
  },
]

export const HERO_FORM_CODE = `<form action="${ENDPOINT}" method="POST">

  <input type="hidden" name="accessKey" value="ml_live_...">

  <input type="text" name="name" required>
  <input type="email" name="email" required>
  <textarea name="message" required></textarea>

  <button type="submit">Submit Form</button>
</form>`

export const HOW_CODE_TABS = [
  { id: 'html', label: 'HTML', icon: '/tech/html5.svg' },
  { id: 'javascript', label: 'JavaScript', icon: '/tech/javascript.svg' },
  { id: 'react', label: 'React', icon: '/tech/react.svg' },
  { id: 'more', label: 'More', icon: null },
] as const

export type HowTabId = (typeof HOW_CODE_TABS)[number]['id']

export const HOW_CODE: Record<
  HowTabId,
  { label: string; mode: 'html' | 'js'; code: string }
> = {
  html: {
    label: 'HTML',
    mode: 'html',
    code: `<form action="${ENDPOINT}" method="POST">

    <!-- Replace with your Access Key -->
    <input type="hidden" name="accessKey" value="ml_live_your_key_here">

    <!-- Form Inputs. Each input must have a name="" attribute -->
    <input type="text" name="name" required>
    <input type="email" name="email" required>
    <textarea name="message" required></textarea>

    <!-- Honeypot Spam Protection -->
    <input type="text" name="_gotcha" style="display: none;" tabindex="-1" autocomplete="off">

    <!-- Custom Confirmation / Redirect Page -->
    <!-- <input type="hidden" name="redirectTo" value="https://mywebsite.com/thanks"> -->

    <button type="submit">Submit Form</button>

</form>`,
  },
  javascript: {
    label: 'JavaScript',
    mode: 'js',
    code: `const form = document.querySelector("#contact-form");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));

  const res = await fetch("${ENDPOINT}", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
    },
    body: JSON.stringify({
      accessKey: "ml_live_your_key_here",
      ...data,
    }),
  });

  if (!res.ok) throw new Error("Failed to send form");
  form.reset();
});`,
  },
  react: {
    label: 'React',
    mode: 'js',
    code: `import { useState, type FormEvent } from "react";

export function ContactForm() {
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const res = await fetch("${ENDPOINT}", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ accessKey: "ml_live_your_key_here", ...data }),
    });
    if (res.ok) {
      form.reset();
      setSent(true);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <input type="text" name="_gotcha" style={{ display: "none" }} tabIndex={-1} />
      <input type="text" name="name" placeholder="Your name" required />
      <input type="email" name="email" placeholder="you@example.com" required />
      <textarea name="message" placeholder="Your message" required />
      <button type="submit">Submit Form</button>
      {sent && <p>Thanks! Your message has been sent.</p>}
    </form>
  );
}`,
  },
  more: {
    label: 'More',
    mode: 'js',
    code: `// More examples live in the docs: Vue, Nuxt, Svelte, Astro, Next.js, cURL
const res = await fetch("${ENDPOINT}", {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json" },
  body: JSON.stringify({
    accessKey: "ml_live_your_key_here",
    name: "Jane Doe",
    email: "jane@example.com",
    message: "Hello from my static site!",
  }),
});

const result = await res.json();
if (!res.ok || !result.success) throw new Error(result.error);`,
  },
}

export const ACCESS_KEY_SNIPPET =
  '<input type="hidden" name="accessKey" value="ml_live_your_key_here">'

export const HOSTS: { name: string; slug: string; iconOnly?: boolean }[] = [
  { name: 'Vercel', slug: 'vercel' },
  { name: 'Netlify', slug: 'netlify' },
  { name: 'AWS', slug: 'aws' },
  { name: 'GitHub', slug: 'github', iconOnly: true },
  { name: 'DigitalOcean', slug: 'digitalocean' },
  { name: 'Cloudflare', slug: 'cloudflare' },
  { name: 'GoDaddy', slug: 'godaddy' },
]

export const FAQS = [
  {
    q: 'Is this service really free?',
    a: 'Yes. Every form includes 250 email deliveries per 30-day period on the free plan, with no credit card required. Quotas reset every 30 days and failed deliveries roll the slot back automatically.',
  },
  {
    q: 'What are the limits of the free plan?',
    a: 'Each form includes 250 submissions per month, a 128 KB request body cap, spam protection, the Inbox, and the Leads pipeline. Create one form per website or form type.',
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
