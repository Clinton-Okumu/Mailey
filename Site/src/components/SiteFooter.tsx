import {
  APP_URL,
  CONTACT_EMAIL,
  CONTACT_HREF,
  DOCS_URL,
} from '../lib/config'

const YEAR = new Date().getFullYear()

const FOOTER_COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Features', href: '/features' },
      { label: 'How it works', href: '/#how-it-works' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'Form Templates', href: APP_URL },
      { label: 'Integrations', href: `${APP_URL}` },
      { label: 'Documentation', href: DOCS_URL },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Form to HTML', href: DOCS_URL },
      { label: 'Contact form examples', href: DOCS_URL },
      { label: 'Framework snippets', href: DOCS_URL },
      { label: 'Contact form templates', href: DOCS_URL },
      { label: 'AI coding agents', href: DOCS_URL },
      { label: 'MCP server', href: DOCS_URL },
      { label: 'llms.txt', href: '/llms.txt' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Help & Support', href: CONTACT_HREF },
      {
        label: 'Submit Feedback',
        href: `mailto:${CONTACT_EMAIL}?subject=Mailey%20feedback`,
      },
      { label: 'Contact Us', href: '/contact' },
      { label: 'Open Dashboard', href: APP_URL },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms of Service', href: `${APP_URL}/terms` },
      { label: 'Privacy Policy', href: `${APP_URL}/privacy` },
      { label: 'Acceptable Use', href: `${APP_URL}/terms` },
      { label: 'Data Processing (DPA)', href: `${APP_URL}/privacy` },
      {
        label: 'Report Abuse',
        href: `mailto:${CONTACT_EMAIL}?subject=Report%20abuse`,
      },
    ],
  },
]

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-columns">
          {FOOTER_COLUMNS.map((column) => (
            <nav
              key={column.title}
              className="footer-col"
              aria-labelledby={`footer-${column.title.toLowerCase()}`}
            >
              <h2 id={`footer-${column.title.toLowerCase()}`}>{column.title}</h2>
              <ul>
                {column.links.map((link) => (
                  <li key={link.label}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <p className="footer-copyright" suppressHydrationWarning>
          Copyright © {YEAR} Mailey
        </p>
      </div>
    </footer>
  )
}
