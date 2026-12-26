import {
  getRouteSeo,
  structuredDataForPath,
} from './seo-meta'

function upsertMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    document.head.appendChild(el)
  }
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value)
  }
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  )
  if (!el) {
    el = document.createElement('link')
    el.rel = 'canonical'
    document.head.appendChild(el)
  }
  el.href = href
}

/** Update browser-side metadata when the client-side route changes. */
export function applyRouteSeo(pathname: string) {
  if (typeof document === 'undefined') return

  const meta = getRouteSeo(pathname)
  document.title = meta.title
  upsertCanonical(meta.canonical)

  upsertMeta('meta[name="description"]', {
    name: 'description',
    content: meta.description,
  })
  upsertMeta('meta[name="robots"]', {
    name: 'robots',
    content: meta.robots,
  })
  upsertMeta('meta[property="og:title"]', {
    property: 'og:title',
    content: meta.title,
  })
  upsertMeta('meta[property="og:description"]', {
    property: 'og:description',
    content: meta.description,
  })
  upsertMeta('meta[property="og:url"]', {
    property: 'og:url',
    content: meta.canonical,
  })
  upsertMeta('meta[name="twitter:title"]', {
    name: 'twitter:title',
    content: meta.title,
  })
  upsertMeta('meta[name="twitter:description"]', {
    name: 'twitter:description',
    content: meta.description,
  })

  let script = document.head.querySelector<HTMLScriptElement>(
    'script#seo-jsonld',
  )
  if (!script) {
    script = document.createElement('script')
    script.type = 'application/ld+json'
    script.id = 'seo-jsonld'
    document.head.appendChild(script)
  }
  script.textContent = JSON.stringify(structuredDataForPath(pathname))
}
