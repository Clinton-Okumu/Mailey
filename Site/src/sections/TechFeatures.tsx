import { FEATURES, TECHNOLOGIES } from '../data/content'
import { ButtonLink } from '../components/Button'
import { FeatureCard } from '../components/FeatureCard'

export function TechFeatures() {
  return (
    <section className="features" id="features" aria-labelledby="tech-heading">
      <div className="container">
        <div className="tech-wall">
          <h2 id="tech-heading" className="tech-heading">
            Works with any Technologies
          </h2>
          <ul className="tech-list">
            {TECHNOLOGIES.map((tech) => (
              <li key={tech.name}>
                <img
                  src={tech.src}
                  alt={tech.name}
                  width={40}
                  height={40}
                  loading="lazy"
                />
              </li>
            ))}
          </ul>
        </div>

        <div className="feature-grid">
          {FEATURES.map((feature) => (
            <FeatureCard
              key={feature.title}
              title={feature.title}
              body={feature.body}
              icon={feature.icon}
            />
          ))}
        </div>

        <div className="features-cta">
          <ButtonLink href="/features" arrow>
            View all features
          </ButtonLink>
        </div>
      </div>
    </section>
  )
}
