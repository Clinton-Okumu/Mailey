import { FEATURES_PAGE } from '../data/content'
import { APP_URL } from '../lib/config'
import { ButtonLink } from '../components/Button'
import { FeatureCard } from '../components/FeatureCard'

export function FeaturesPage() {
  return (
    <div className="features-page">
      <div className="container features-page-inner">
        <header className="features-page-header">
          <h1>Features</h1>
          <p>Create your best contact form with these features.</p>
        </header>

        <div className="feature-grid features-page-grid">
          {FEATURES_PAGE.map((feature) => (
            <FeatureCard
              key={feature.title}
              title={feature.title}
              body={feature.body}
              icon={feature.icon}
              headingLevel="h2"
            />
          ))}
        </div>

        <section className="pro-card" aria-labelledby="pro-heading">
          <h2 id="pro-heading">Unlock more with Pro</h2>
          <p>
            Higher monthly limits, team collaboration, webhooks, and integrations
            are planned for paid plans. Start free and upgrade when you need
            them.
          </p>
          <div className="pro-actions">
            <ButtonLink href="/pricing">Compare Plans</ButtonLink>
            <ButtonLink href={APP_URL}>Upgrade to Pro</ButtonLink>
          </div>
          <p className="pro-fineprint">No credit card required · Cancel anytime</p>
        </section>

        <section className="get-started-panel" aria-labelledby="get-started-heading">
          <h2 id="get-started-heading">Get Started!</h2>
          <p>Create your contact form for static website in minutes.</p>
          <ButtonLink href={APP_URL}>Create your Form</ButtonLink>
          <p className="get-started-fineprint">Get started for free</p>
        </section>
      </div>
    </div>
  )
}
