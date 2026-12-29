import { useSyncExternalStore } from 'react'

export interface SiteLocation {
  path: string
  search: string
  hash: string
}

const APP_ROUTES = new Set(['/', '/features', '/pricing', '/contact', '/blog'])

/** Normalize a pathname by stripping trailing slashes (except for root). */
function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/'
}

const isBrowser = typeof window !== 'undefined'

function readLocation(): SiteLocation {
  if (!isBrowser) {
    return { path: '/', search: '', hash: '' }
  }
  return {
    path: normalizePath(window.location.pathname),
    search: window.location.search,
    hash: window.location.hash,
  }
}

let currentLocation = readLocation()

/** Set the location used while prerendering each route at build time. */
export function setServerLocation(pathname: string) {
  currentLocation = {
    path: normalizePath(pathname),
    search: '',
    hash: '',
  }
}
const listeners = new Set<() => void>()

function emit() {
  currentLocation = readLocation()
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Reactive location for the marketing site's client-side routes. */
export function useSiteLocation(): SiteLocation {
  return useSyncExternalStore(
    subscribe,
    () => currentLocation,
    () => currentLocation,
  )
}

/** Whether a pathname is served by this single-page app. */
export function isAppRoute(pathname: string): boolean {
  return APP_ROUTES.has(normalizePath(pathname))
}

function scrollToHash(hash: string): boolean {
  if (!hash || hash === '#') return false
  const id = decodeURIComponent(hash.slice(1))
  if (id === 'top') {
    window.scrollTo(0, 0)
    return true
  }
  const target = document.getElementById(id)
  if (!target) return false
  target.scrollIntoView()
  return true
}

/**
 * Scroll for the current history entry: hash targets win, then a saved
 * scroll position (Back/Forward), otherwise jump to the top of the new page.
 */
export function applyLocationScroll() {
  const { hash } = readLocation()
  if (hash && scrollToHash(hash)) return
  const state = window.history.state as { scrollY?: number } | null
  if (state && typeof state.scrollY === 'number' && state.scrollY > 0) {
    window.scrollTo(0, state.scrollY)
    return
  }
  window.scrollTo(0, 0)
}

/**
 * Navigate to an internal route without a full page reload.
 * Saves the outgoing scroll position so Back/Forward can restore it.
 */
export function navigate(to: string) {
  const url = new URL(to, window.location.href)
  const nextPath = normalizePath(url.pathname)
  const nextUrl = `${nextPath}${url.search}${url.hash}`
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`

  if (nextUrl === currentUrl) {
    if (!scrollToHash(url.hash)) window.scrollTo(0, 0)
    return
  }

  try {
    window.history.replaceState(
      { ...(window.history.state || {}), scrollY: window.scrollY },
      '',
      currentUrl,
    )
  } catch {
    // Ignore history failures (e.g. rate limits) and still update the URL.
  }

  try {
    window.history.pushState({ scrollY: 0 }, '', nextUrl)
  } catch {
    window.location.assign(nextUrl)
    return
  }

  emit()
}

/**
 * Intercept plain left clicks on same-origin links to app routes.
 * Modifier clicks, new-tab/window links, downloads, and external links
 * retain their native browser behavior.
 */
export function handleInternalLinkClick(event: MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }

  const target = event.target
  if (!(target instanceof Element)) return
  const anchor = target.closest('a')
  if (!anchor) return
  if (anchor.target && anchor.target !== '_self') return
  if (anchor.hasAttribute('download')) return

  const href = anchor.getAttribute('href')
  if (!href || href.startsWith('mailto:') || href.startsWith('tel:')) return

  const url = new URL(href, window.location.href)
  if (url.origin !== window.location.origin) return
  if (!isAppRoute(url.pathname)) return

  event.preventDefault()
  navigate(url.pathname + url.search + url.hash)
}

/** Register popstate handling and return a cleanup function. */
export function listenForHistoryChanges(): () => void {
  const onPopState = () => emit()
  window.addEventListener('popstate', onPopState)
  return () => window.removeEventListener('popstate', onPopState)
}
