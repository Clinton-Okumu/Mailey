import { HERO_FORM_CODE, STATS } from '../data/content'
import { ENDPOINT } from '../lib/config'
import { APP_URL } from '../lib/config'
import { ButtonLink } from '../components/Button'
import { HighlightedCode } from '../components/HighlightedCode'

export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <div className="container hero-inner">
        <div className="hero-copy">
          <h1 id="hero-heading">Contact Forms for Modern Websites</h1>
          <p className="hero-lede">
            Receive your form submissions directly in your email inbox with our
            contact form API service. No server or backend code needed. It&apos;s
            free!
          </p>
          <ButtonLink href={APP_URL}>Create your Form — Free</ButtonLink>
          <p className="fineprint">
            No credit card required. 250 submissions/month free, forever.
          </p>
        </div>

        <div className="code-stage">
          <div className="how-note" aria-hidden="true">
            <span>How it works</span>
            <svg viewBox="0 0 92 68" fill="none">
              <path
                d="M6 4c3 22 22 39 52 43"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <path
                d="M45 36l13 11-16 5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <pre
            className="code-card"
            tabIndex={0}
            aria-label={`Example HTML form posting to ${ENDPOINT}`}
          >
            <code>
              <HighlightedCode code={HERO_FORM_CODE} mode="html" />
            </code>
          </pre>
        </div>

        <dl className="stats">
          {STATS.map((stat) => (
            <div key={stat.label} className="stat">
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
