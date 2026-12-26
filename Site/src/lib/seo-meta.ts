import { FAQS } from '../data/faqs.ts'

export const SITE_ORIGIN = 'https://mailey-mail.co.ke'
export const SITE_NAME = 'Mailey'
export const SITE_APP_URL = 'https://app.mailey-mail.co.ke'
export const SITE_DOCS_URL = `${SITE_APP_URL}/docs`
export const CONTACT_EMAIL = 'forms@mailey-mail.co.ke'
export const OG_IMAGE_URL = `${SITE_ORIGIN}/og-image.png`

export interface RouteSeo {
  path: string
  title: string
  description: string
  robots?: string
  ogType?: 'website' | 'article'
}

const DEFAULT_ROBOTS =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'

export const ROUTE_SEO: Record<string, RouteSeo> = {
  '/': {
    path: '/',
    title: 'Mailey — Free Form-to-Email Backend for Static Sites',
    description:
      'Collect form submissions on any static site or AI-built app and get clean email notifications. Free forever — 250 submissions/month, Inbox, Leads pipeline, and MCP for AI agents. No backend code.',
    robots: DEFAULT_ROBOTS,
  },
  '/features': {
    path: '/features',
    title: 'Features — Form Backend, Spam Protection & AI Triage | Mailey',
    description:
      'Explore Mailey: no backend code, copy-paste HTML and JavaScript snippets, domain locking, honeypot spam protection, optional AI triage, CSV exports, and a hosted MCP server for AI agents.',
    robots: DEFAULT_ROBOTS,
  },
  '/pricing': {
    path: '/pricing',
    title: 'Pricing — Free Form-to-Email Backend | Mailey',
    description:
      'Start free with 250 submissions every month and unlimited forms. Compare Mailey pricing for higher limits, team collaboration, webhooks, and advanced protection.',
    robots: DEFAULT_ROBOTS,
  },
  '/contact': {
    path: '/contact',
    title: 'Contact Mailey — Form Backend Support',
    description:
      'Get in touch with the Mailey team for setup help, feedback, billing questions, or partnership enquiries about our form-to-email backend.',
    robots: DEFAULT_ROBOTS,
  },
  '/blog': {
    path: '/blog',
    title: 'Blog — Form & Static Site Guides | Mailey',
    description:
      'Guides, release notes, and tips for adding contact forms to static websites, React, Astro, Next.js, Webflow, and other modern sites.',
    robots: 'noindex, follow',
  },
}

export function normalizeSeoPath(pathname: string): string {
  const clean = pathname.split(/[?#]/)[0].replace(/\/+$/, '')
  return clean === '' ? '/' : clean
}

export function getRouteSeo(pathname: string): RouteSeo & {
  canonical: string
  robots: string
} {
  const path = normalizeSeoPath(pathname)
  const meta = ROUTE_SEO[path]
  if (!meta) {
    return {
      ...ROUTE_SEO['/'],
      path: '/',
      canonical: `${SITE_ORIGIN}/`,
      robots: 'noindex, follow',
    }
  }
  return {
    ...meta,
    canonical: `${SITE_ORIGIN}${meta.path === '/' ? '/' : meta.path}`,
    robots: meta.robots ?? DEFAULT_ROBOTS,
  }
}

export function structuredDataForPath(
  pathname: string,
): Record<string, unknown> {
  const path = normalizeSeoPath(pathname)
  const meta = getRouteSeo(path)
  const orgId = `${SITE_ORIGIN}/#organization`
  const siteId = `${SITE_ORIGIN}/#website`
  const appId = `${SITE_ORIGIN}/#software`

  const organization = {
    '@type': 'Organization',
    '@id': orgId,
    name: SITE_NAME,
    url: SITE_ORIGIN,
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_ORIGIN}/apple-touch-icon.png`,
      width: 180,
      height: 180,
    },
    email: CONTACT_EMAIL,
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: CONTACT_EMAIL,
      availableLanguage: ['en'],
    },
  }

  const website = {
    '@type': 'WebSite',
    '@id': siteId,
    name: SITE_NAME,
    url: `${SITE_ORIGIN}/`,
    description: ROUTE_SEO['/'].description,
    inLanguage: 'en',
    publisher: { '@id': orgId },
  }

  const software = {
    '@type': 'SoftwareApplication',
    '@id': appId,
    name: SITE_NAME,
    url: SITE_ORIGIN,
    description: ROUTE_SEO['/'].description,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    browserRequirements: 'Requires JavaScript for the dashboard; HTML forms work without JavaScript.',
    applicationSubCategory: 'Form backend',
    featureList: [
      'Form-to-email backend for static sites',
      'HTML, JavaScript, React, Next.js, Vue, Astro, Svelte snippets',
      'Spam protection with honeypot, domain locking, and rate limits',
      'Optional AI spam triage with intent tags and reply drafts',
      'Dashboard Inbox, Leads pipeline, CSV export',
      'Hosted MCP server for AI coding agents',
      'Free plan with 250 submissions per month',
    ],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      url: `${SITE_ORIGIN}/pricing`,
    },
    publisher: { '@id': orgId },
  }

  if (path === '/') {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        website,
        organization,
        software,
        {
          '@type': 'FAQPage',
          mainEntity: FAQS.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        },
      ],
    }
  }

  const page: Record<string, unknown> = {
    '@type':
      path === '/contact'
        ? 'ContactPage'
        : path === '/blog'
          ? 'Blog'
          : 'WebPage',
    '@id': `${meta.canonical}#webpage`,
    url: meta.canonical,
    name: meta.title,
    description: meta.description,
    inLanguage: 'en',
    isPartOf: { '@id': siteId },
    about: { '@id': appId },
    publisher: { '@id': orgId },
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      page,
      organization,
      {
        '@type': 'BreadcrumbList',
        '@id': `${meta.canonical}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: `${SITE_ORIGIN}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: path === '/contact' ? 'Contact' : path.slice(1).charAt(0).toUpperCase() + path.slice(2),
            item: meta.canonical,
          },
        ],
      },
    ],
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Renders the complete route-specific <head> SEO block. Used at build time
 * for index.html and the static per-route HTML entry files.
 */
export function renderSeoHead(pathname: string): string {
  const meta = getRouteSeo(pathname)
  const jsonLd = JSON.stringify(structuredDataForPath(pathname)).replace(
    /</g,
    '\\u003c',
  )
  const attr = (value: string) => escapeHtml(value)

  return [
    `    <title>${escapeHtml(meta.title)}</title>`,
    `    <meta name="description" content="${attr(meta.description)}" />`,
    `    <meta name="robots" content="${attr(meta.robots)}" />`,
    `    <meta name="author" content="${SITE_NAME}" />`,
    `    <meta name="application-name" content="${SITE_NAME}" />`,
    `    <link rel="canonical" href="${attr(meta.canonical)}" />`,
    `    <link rel="alternate" type="text/markdown" href="${SITE_ORIGIN}/llms.txt" title="LLM-readable site guide" />`,
    `    <meta property="og:site_name" content="${SITE_NAME}" />`,
    `    <meta property="og:locale" content="en_US" />`,
    `    <meta property="og:type" content="${meta.ogType ?? 'website'}" />`,
    `    <meta property="og:title" content="${attr(meta.title)}" />`,
    `    <meta property="og:description" content="${attr(meta.description)}" />`,
    `    <meta property="og:url" content="${attr(meta.canonical)}" />`,
    `    <meta property="og:image" content="${OG_IMAGE_URL}" />`,
    `    <meta property="og:image:alt" content="Mailey — Free form-to-email backend for static websites" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${attr(meta.title)}" />`,
    `    <meta name="twitter:description" content="${attr(meta.description)}" />`,
    `    <meta name="twitter:image" content="${OG_IMAGE_URL}" />`,
    `    <meta name="twitter:image:alt" content="Mailey — Free form-to-email backend for static websites" />`,
    `    <script type="application/ld+json" id="seo-jsonld">${jsonLd}</script>`,
  ].join('\n')
}
