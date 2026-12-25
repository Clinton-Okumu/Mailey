import { Fragment, useState } from 'react'
import { APP_URL, CONTACT_EMAIL } from '../lib/config'
import { ButtonLink } from '../components/Button'
import { ArrowIcon } from '../components/icons'

type Billing = 'monthly' | 'yearly'

const STUDENT_APPLY_HREF = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  'Special Pricing Application',
)}`

const PERSONAL_FEATURES = [
  'Unlimited Forms',
  '250 Monthly Submissions',
  'Unlimited Domains',
  'Advanced Spam Protection',
  'hCaptcha Integration',
  'Custom Redirect Page',
  'All Basic Features',
]

const PRO_FEATURES = [
  'Everything from Free Plan',
  '10k Monthly Submissions',
  'Team Collaboration',
  'File Upload / Attachments',
  'reCaptcha & Cloudflare Turnstile',
  'Autoresponders / Auto Reply',
  'Restrict to Domains',
  '3rd Party Integrations (Webhooks)',
  'Google Sheets, Notion, Slack, etc.',
  'Multiple Email Recipients',
  'Add CC Emails & more..',
]

const AGENCY_FEATURES = [
  '20k Monthly Submissions',
  'Team Collaboration',
  '20 Email Addresses Included',
  'Unlimited Emails with add-ons',
  'Manage from single account',
  'Dedicated Support',
]

const PRICING_STATS = [
  { value: '412,000+', label: 'People' },
  { value: '13.2 million+', label: 'Emails delivered' },
  { value: '99.9%', label: 'Uptime' },
  { value: '220,000+', label: 'Spam submissions blocked' },
]

const TRUST_POINTS = [
  'Secure checkout by Paddle',
  'Cancel anytime',
  '7-day refund policy',
  'GDPR friendly',
  'Hosted on AWS',
]

type CompareCell = string | boolean

interface CompareRow {
  label: string
  info?: string
  cells: [CompareCell, CompareCell, CompareCell, CompareCell]
}

const COMPARE_SECTIONS: { title: string; rows: CompareRow[] }[] = [
  {
    title: 'PLAN BASICS',
    rows: [
      {
        label: 'Monthly Submissions',
        cells: ['250', '5k', '10k', '20k'],
      },
      {
        label: 'Unlimited Forms',
        info: 'Create as many form endpoints as you need.',
        cells: [true, true, true, true],
      },
      {
        label: 'Unlimited Domains',
        info: 'Lock each form to one or more allowed domains.',
        cells: [true, true, true, true],
      },
      {
        label: 'Export to CSV',
        cells: [true, true, true, true],
      },
      {
        label: 'Max Email Recipients',
        info: 'Recipients that can receive notifications per submission.',
        cells: ['1', 'Up to 3', 'Up to 5', 'Up to 10'],
      },
      {
        label: 'Linked Email Addresses',
        info: 'Verified email addresses linked to your account.',
        cells: ['2 included', '5 included', '10 included', '20 included'],
      },
      {
        label: 'Extra Linked Emails',
        info: 'Buy additional linked email addresses.',
        cells: [false, false, '$5/25 emails/mo', '$5/25 emails/mo'],
      },
      {
        label: 'Form Submission History',
        info: 'How long submissions stay in your Inbox.',
        cells: ['30 days', '3 months', '1 year', '1 year'],
      },
    ],
  },
  {
    title: 'FEATURES',
    rows: [
      {
        label: 'File Upload / Attachments',
        cells: [false, false, true, true],
      },
      {
        label: 'Autoresponders / Auto Reply',
        cells: [false, false, true, true],
      },
      {
        label: 'Custom Redirect Page',
        cells: [true, true, true, true],
      },
      {
        label: 'Advanced Spam Protection',
        info: 'Honeypots, rate limiting, and domain locking on every form.',
        cells: [true, true, true, true],
      },
      {
        label: 'hCaptcha / reCaptcha & Turnstile',
        cells: [true, true, true, true],
      },
      {
        label: 'Team Collaboration',
        cells: [false, false, true, true],
      },
      {
        label: 'Webhooks & 3rd Party Integrations',
        info: 'Connect Google Sheets, Notion, Slack, and custom webhooks.',
        cells: [false, false, true, true],
      },
      {
        label: 'Dedicated Support',
        cells: [false, false, false, true],
      },
    ],
  },
]

function PlanCheck() {
  return (
    <svg className="plan-check" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="9" fill="#38bdf8" />
      <path
        d="M6 10.3l2.6 2.6L14.2 7.3"
        fill="none"
        stroke="#0b1120"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function TrustCheck() {
  return (
    <svg className="trust-check" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3 8.4l3.1 3.1L13 4.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CompareYes() {
  return (
    <svg className="compare-mark compare-mark--yes" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M4 10.5l4 4L16.5 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CompareNo() {
  return (
    <svg className="compare-mark compare-mark--no" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M5.5 5.5l9 9M14.5 5.5l-9 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function FeatureList({ items }: { items: string[] }) {
  return (
    <ul className="plan-features">
      {items.map((item) => (
        <li key={item}>
          <PlanCheck />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

export function PricingPage() {
  const [billing, setBilling] = useState<Billing>('yearly')
  const isYearly = billing === 'yearly'

  const compareColumns = [
    {
      name: 'Free',
      price: '$0',
      note: 'free forever',
      cta: 'Start Free',
      href: APP_URL,
      primary: false,
    },
    {
      name: 'Starter',
      price: '$57',
      note: 'per year',
      cta: 'Apply',
      href: STUDENT_APPLY_HREF,
      primary: false,
    },
    {
      name: 'Pro',
      price: isYearly ? '$14/mo' : '$17/mo',
      note: isYearly ? 'billed yearly' : 'billed monthly',
      cta: 'Upgrade to Pro',
      href: APP_URL,
      primary: true,
    },
    {
      name: 'Agency',
      price: isYearly ? '$39/mo' : '$46/mo',
      note: isYearly ? 'billed yearly' : 'billed monthly',
      cta: 'Get Agency',
      href: APP_URL,
      primary: false,
    },
  ]

  return (
    <div className="pricing-page">
      <div className="container pricing-inner">
        <header className="pricing-header">
          <h1>Pricing</h1>
          <p>Free for Ever. Only Pay for Extra Features.</p>
        </header>

        <div className="pricing-billing">
          <button
            type="button"
            className={`billing-label${!isYearly ? ' is-active' : ''}`}
            aria-pressed={!isYearly}
            onClick={() => setBilling('monthly')}
          >
            Monthly Billing
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={isYearly}
            aria-label="Use yearly billing"
            className={`billing-switch${isYearly ? ' is-active' : ''}`}
            onClick={() => setBilling(isYearly ? 'monthly' : 'yearly')}
          >
            <span className="billing-knob" />
          </button>
          <button
            type="button"
            className={`billing-label${isYearly ? ' is-active' : ''}`}
            aria-pressed={isYearly}
            onClick={() => setBilling('yearly')}
          >
            Yearly Billing
          </button>
          <span className="billing-save">2 months free</span>
        </div>

        <div className="pricing-plans">
          <article className="plan-card" aria-label="Personal plan">
            <span className="plan-pill">PERSONAL</span>
            <h2 className="plan-amount plan-amount--free">Free</h2>
            <FeatureList items={PERSONAL_FEATURES} />
            <a className="plan-more" href="/features">
              <ArrowIcon />
              <span>View all features</span>
            </a>
            <ButtonLink href={APP_URL} className="plan-btn plan-btn--gradient">
              Create your form
            </ButtonLink>
            <p className="plan-note">Free for ever</p>
          </article>

          <article
            className="plan-card plan-card--pro"
            aria-label="Pro plan — most popular"
          >
            <span className="plan-popular">POPULAR CHOICE</span>
            <span className="plan-pill">PRO PLAN</span>
            <div className="plan-amount-row">
              <h2 className="plan-amount">{isYearly ? '$14' : '$17'}</h2>
              <span className="plan-period">/mo</span>
            </div>
            <p className="plan-billed">
              {isYearly ? '$173 billed yearly' : 'Billed monthly'}
            </p>
            <p className="plan-save">
              {isYearly
                ? 'You save $36 a year'
                : 'Save $36 a year with yearly billing'}
            </p>
            <FeatureList items={PRO_FEATURES} />
            <a className="plan-more" href="/features">
              <ArrowIcon />
              <span>View all features</span>
            </a>
            <ButtonLink
              href={APP_URL}
              className="plan-btn plan-btn--indigo"
            >
              Upgrade to Pro
            </ButtonLink>
            <p className="plan-note">
              Secure payment by Paddle. Taxes calculated at checkout.
              <br />
              Cancel anytime · 7-day refund policy
            </p>
          </article>

          <article className="plan-card" aria-label="Agency and team plan">
            <span className="plan-pill">AGENCY &amp; TEAM</span>
            <div className="plan-amount-row">
              <h2 className="plan-amount">{isYearly ? '$39' : '$46'}</h2>
              <span className="plan-period">/mo</span>
            </div>
            <p className="plan-billed">
              {isYearly ? '$463 billed yearly' : 'Billed monthly'}
            </p>
            <p className="plan-save">
              {isYearly
                ? 'You save $80 a year'
                : 'Save $80 a year with yearly billing'}
            </p>
            <FeatureList items={AGENCY_FEATURES} />
            <a className="plan-more" href="/features">
              <ArrowIcon />
              <span>View all features</span>
            </a>
            <ButtonLink href={APP_URL} className="plan-btn plan-btn--gradient">
              Get Agency
            </ButtonLink>
            <p className="plan-note">
              Secure payment by Paddle. Taxes calculated at checkout.
              <br />
              Cancel anytime · 7-day refund policy
            </p>
          </article>
        </div>

        <section className="pricing-proof" aria-label="Mailey by the numbers">
          <dl className="pricing-stats">
            {PRICING_STATS.map((stat) => (
              <div key={stat.label} className="pricing-stat">
                <dt>{stat.label}</dt>
                <dd>{stat.value}</dd>
              </div>
            ))}
          </dl>

          <ul className="pricing-trust">
            {TRUST_POINTS.map((point) => (
              <li key={point}>
                <TrustCheck />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          <div className="pricing-student">
            <p>
              <strong>
                Affordable Yearly only plan for students, budding startups and
                non-profits at $57 per year.
              </strong>
            </p>
            <p>
              5k Monthly Submissions with limited paid features. No file uploads
              or autoresponders.{' '}
              <a href={STUDENT_APPLY_HREF}>Apply for Special Pricing</a>
            </p>
          </div>
        </section>

        <section className="pricing-compare" aria-labelledby="compare-heading">
          <header className="pricing-compare-header">
            <h2 id="compare-heading">Compare Plans</h2>
            <p>Choose the plan that fits your needs</p>
          </header>

          <div className="compare-table-wrap">
            <table className="compare-table">
              <caption className="visually-hidden">
                Compare Mailey plans and features
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="compare-features-heading">
                    Features
                  </th>
                  {compareColumns.map((column) => (
                    <th scope="col" key={column.name}>
                      <div className="compare-plan-head">
                        <span className="compare-plan-name">
                          {column.name}
                        </span>
                        <span className="compare-plan-price">
                          {column.price}
                        </span>
                        <span className="compare-plan-note">
                          {column.note}
                        </span>
                        <a
                          href={column.href}
                          className={`compare-plan-btn${
                            column.primary ? ' is-primary' : ''
                          }`}
                        >
                          {column.cta}
                        </a>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE_SECTIONS.map((section) => (
                  <Fragment key={section.title}>
                    <tr className="compare-section-row">
                      <th scope="colgroup" colSpan={5}>
                        {section.title}
                      </th>
                    </tr>
                    {section.rows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">
                          <span className="compare-row-label">
                            {row.label}
                            {row.info && (
                              <span
                                className="compare-info"
                                title={row.info}
                                aria-hidden="true"
                              >
                                i
                              </span>
                            )}
                          </span>
                        </th>
                        {row.cells.map((cell, index) => (
                          <td key={`${row.label}-${index}`}>
                            {cell === true ? (
                              <CompareYes />
                            ) : cell === false ? (
                              <CompareNo />
                            ) : (
                              cell
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="pricing-get-started" aria-labelledby="pricing-cta-heading">
          <div className="get-started-panel">
            <h2 id="pricing-cta-heading">Get Started!</h2>
            <p>Create your contact form for static website in minutes.</p>
            <ButtonLink href={APP_URL} className="plan-btn--gradient">
              Create your Form
            </ButtonLink>
            <p className="get-started-fineprint">Get started for free</p>
          </div>
        </section>
      </div>
    </div>
  )
}
