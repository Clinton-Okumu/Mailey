import { useEffect, useState } from 'react'

export type ThemePreference = 'light' | 'dark' | null
export type RenderedTheme = 'light' | 'dark'

const STORAGE_KEY = 'mailey:color-scheme'
const CHANGE_EVENT = 'mailey:color-scheme-change'

interface ThemeChangeDetail {
  preference: ThemePreference
}

function readStoredPreference(): ThemePreference {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

function getSystemTheme(): RenderedTheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function applyMeta(preference: ThemePreference) {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  )
  if (meta) meta.content = preference ?? 'light dark'
}

/**
 * Manages the site color scheme override stored in localStorage and reflected
 * in <meta name="color-scheme">. Supports System (no stored value), Light, and
 * Dark, and keeps every toggle instance and tab in sync.
 */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(
    readStoredPreference,
  )
  const [systemTheme, setSystemTheme] = useState<RenderedTheme>(getSystemTheme)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onSystemChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light')
    }

    // Another tab changed the stored override.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return
      const next: ThemePreference =
        event.newValue === 'light' || event.newValue === 'dark'
          ? event.newValue
          : null
      setPreference(next)
      applyMeta(next)
    }

    // Another toggle instance in this tab changed the override.
    const onLocalChange = (event: Event) => {
      const detail = (event as CustomEvent<ThemeChangeDetail>).detail
      const next = detail?.preference ?? readStoredPreference()
      setPreference(next)
      applyMeta(next)
    }

    media.addEventListener('change', onSystemChange)
    window.addEventListener('storage', onStorage)
    window.addEventListener(CHANGE_EVENT, onLocalChange)
    applyMeta(readStoredPreference())

    return () => {
      media.removeEventListener('change', onSystemChange)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(CHANGE_EVENT, onLocalChange)
    }
  }, [])

  const rendered: RenderedTheme = preference ?? systemTheme

  const toggleTheme = () => {
    const target: RenderedTheme = rendered === 'dark' ? 'light' : 'dark'
    // If the target matches the system preference, we're reverting to System.
    const next: ThemePreference = target === systemTheme ? null : target
    try {
      if (next === null) window.localStorage.removeItem(STORAGE_KEY)
      else window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Storage unavailable: still apply for this page.
    }
    setPreference(next)
    applyMeta(next)
    window.dispatchEvent(
      new CustomEvent<ThemeChangeDetail>(CHANGE_EVENT, {
        detail: { preference: next },
      }),
    )
  }

  return { preference, rendered, toggleTheme }
}
