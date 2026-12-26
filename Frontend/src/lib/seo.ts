const APP_ORIGIN = 'https://app.mailey-mail.co.ke'

interface SeoOptions {
  title?: string
  description?: string
  path?: string
  robots?: string
  ogType?: 'website' | 'article'
  jsonLd?: Record<string, unknown> | null
}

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

/** Update browser metadata for dashboard, docs, and legal routes. */
export function setSeo({
  title,
  description,
  path,
  robots,
  ogType,
  jsonLd,
}: SeoOptions) {
  if (typeof document === 'undefined') return

  if (title) document.title = title
  const heading = title || document.title
  if (description) {
    upsertMeta('meta[name="description"]', {
      name: 'description',
      content: description,
    })
  }
  if (robots) {
    upsertMeta('meta[name="robots"]', { name: 'robots', content: robots })
  }
  if (path !== undefined) {
    const canonical = `${APP_ORIGIN}${path === '/' ? '/' : path}`
    upsertCanonical(canonical)
    upsertMeta('meta[property="og:url"]', {
      property: 'og:url',
      content: canonical,
    })
  }
  upsertMeta('meta[property="og:title"]', {
    property: 'og:title',
    content: heading,
  })
  if (description) {
    upsertMeta('meta[property="og:description"]', {
      property: 'og:description',
      content: description,
    })
  }
  if (ogType) {
    upsertMeta('meta[property="og:type"]', {
      property: 'og:type',
      content: ogType,
    })
  }
  upsertMeta('meta[name="twitter:title"]', {
    name: 'twitter:title',
    content: heading,
  })
  if (description) {
    upsertMeta('meta[name="twitter:description"]', {
      name: 'twitter:description',
      content: description,
    })
  }

  const existingScript =
    document.head.querySelector<HTMLScriptElement>('script#seo-jsonld')
  if (jsonLd) {
    const script = existingScript ?? document.createElement('script')
    script.type = 'application/ld+json'
    script.id = 'seo-jsonld'
    script.textContent = JSON.stringify(jsonLd)
    if (!existingScript) document.head.appendChild(script)
  } else if (existingScript && jsonLd === null) {
    existingScript.remove()
  }
}
