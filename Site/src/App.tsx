import './App.css'

const APP_URL = (
  import.meta.env.VITE_APP_URL || 'https://mailey.dev'
).replace(/\/+$/, '')

const FEATURES = [
  {
    title: 'Works with any stack',
    body: 'Plain HTML, React, Next.js, Vue, Nuxt, Svelte, Astro, Hugo, Webflow — one POST endpoint, no SDK required.',
  },
  {
    title: 'Spam protection built in',
    body: 'Honeypot traps, domain locking, rate limits, and optional AI triage that tags intent and drafts replies.',
  },
  {
    title: 'Inbox + Leads pipeline',
    body: 'Every submission lands in your dashboard Inbox and can become a tracked lead with stages, notes, and follow-ups.',
  },
  {
    title: 'AI-agent ready',
    body: 'Copy a per-form AI prompt, or connect the hosted MCP server (/mcp) with scoped API tokens to manage forms, submissions, and leads.',
  },
]

const SNIPPET = `<form action="https://api.example.com/submit" method="POST">
  <input type="hidden" name="accessKey" value="ml_live_..." />
  <input type="text" name="_gotcha" style="display:none" tabindex="-1" autocomplete="off" />
  <input type="text" name="name" placeholder="Your name" required />
  <input type="email" name="email" placeholder="you@example.com" required />
  <textarea name="message" placeholder="Your message" required></textarea>
  <button type="submit">Send</button>
</form>`

export default function App() {
  return (
    <div className="site">
      <header className="site-header">
        <a className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">M</span>
          Mailey
        </a>
        <nav className="site-nav" aria-label="Primary">
          <a href="#features">Features</a>
          <a href="#snippet">Snippet</a>
          <a href="/llms.txt">llms.txt</a>
          <a className="button button-primary" href={APP_URL}>
            Open dashboard
          </a>
        </nav>
      </header>

      <main>
        <section className="hero">
          <p className="eyebrow">Form-to-email for static sites</p>
          <h1>Your forms, straight to your inbox.</h1>
          <p className="lede">
            Mailey turns any HTML or JavaScript form into email delivery — no
            backend, no SDK. Submissions are validated, spam-filtered, and
            delivered with a clean notification, then stored in your Inbox and
            Leads pipeline.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href={APP_URL}>
              Get started
            </a>
            <a className="button button-secondary" href="#snippet">
              See the snippet
            </a>
          </div>
        </section>

        <section id="features" className="section">
          <h2>Everything after the submit button</h2>
          <div className="grid">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="card">
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="snippet" className="section">
          <h2>Drop-in snippet</h2>
          <p className="section-lede">
            Framework-specific examples (React, Next.js, Vue, Nuxt, Svelte,
            Astro, fetch, cURL) live in the dashboard Documentation portal once
            you create a form.
          </p>
          <pre className="code">{SNIPPET}</pre>
          <div className="hero-actions">
            <a className="button button-primary" href={APP_URL}>
              Create a form
            </a>
            <a className="button button-secondary" href="/llms.txt">
              Read llms.txt
            </a>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <span>Mailey — form-to-email, Inbox, Leads, and MCP for AI agents.</span>
        <span>
          <a href="/llms.txt">llms.txt</a> ·{' '}
          <a href={APP_URL}>Dashboard</a>
        </span>
      </footer>
    </div>
  )
}
