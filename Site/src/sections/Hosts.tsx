import { HOSTS } from '../data/content'

function AwsMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 28"
      className="host-aws"
      fill="none"
    >
      <text
        x="4"
        y="17"
        fill="currentColor"
        fontFamily="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
        fontSize="20"
        fontWeight="700"
        letterSpacing="-1"
      >
        aws
      </text>
      <path
        d="M6 22.5c12.5 5.3 32.5 4.4 45 -1.4M51 21.1l3.2 2.1-3.4 1.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Hosts() {
  return (
    <section className="hosts" aria-labelledby="hosts-heading">
      <div className="container hosts-inner">
        <p id="hosts-heading" className="hosts-heading">
          Host anywhere
        </p>
        <ul className="hosts-list">
          {HOSTS.map((host) => (
            <li key={host.name} className="host-item" title={host.name}>
              {host.slug === 'aws' ? (
                <>
                  <AwsMark />
                  <span className="visually-hidden">AWS</span>
                </>
              ) : (
                <>
                  <img
                    src={`/hosts/${host.slug}.svg`}
                    alt={host.iconOnly ? host.name : ''}
                    width={26}
                    height={26}
                    loading="lazy"
                  />
                  {!host.iconOnly && <span>{host.name}</span>}
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
