import { FeatureIcon } from './icons'

interface FeatureCardProps {
  title: string
  body: string
  icon: string
  headingLevel?: 'h2' | 'h3'
}

export function FeatureCard({
  title,
  body,
  icon,
  headingLevel = 'h3',
}: FeatureCardProps) {
  const Heading = headingLevel
  return (
    <article className="feature">
      <div className="feature-icon">
        <FeatureIcon path={icon} />
      </div>
      <Heading>{title}</Heading>
      <p>{body}</p>
    </article>
  )
}
