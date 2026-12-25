import { APP_URL } from '../lib/config'
import { ButtonLink } from '../components/Button'

export function FinalCta() {
  return (
    <section
      className="final-cta"
      id="pricing"
      aria-labelledby="final-cta-heading"
    >
      <div className="container">
        <div className="final-card">
          <h2 id="final-cta-heading">Free forever. Upgrade when you grow.</h2>
          <p>
            Need more than 250 submissions a month? Start free today — higher
            limits, more forms, and advanced workflows are on the roadmap as
            Mailey grows.
          </p>
          <div className="final-actions">
            <ButtonLink href="/pricing">See Plans &amp; Pricing</ButtonLink>
            <ButtonLink href={APP_URL}>Create your Form</ButtonLink>
          </div>
          <p className="final-fineprint">
            No credit card required · Cancel anytime
          </p>
        </div>
      </div>
    </section>
  )
}
