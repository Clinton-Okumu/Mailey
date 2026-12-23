import { useTheme } from '../lib/theme'

interface ThemeToggleProps {
  variant?: 'sidebar' | 'floating'
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  )
}

export function ThemeToggle({ variant = 'sidebar' }: ThemeToggleProps) {
  const { preference, rendered, toggleTheme } = useTheme()
  const isDark = rendered === 'dark'
  const actionLabel = isDark ? 'Switch to light mode' : 'Switch to dark mode'
  const shortLabel = isDark ? 'Light mode' : 'Dark mode'

  if (variant === 'floating') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={actionLabel}
        title={
          preference === null
            ? 'Following your system preference'
            : `Pinned to ${preference} mode`
        }
        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs backdrop-blur transition hover:bg-white hover:text-slate-900"
      >
        {isDark ? <SunIcon /> : <MoonIcon />}
        <span>{shortLabel}</span>
        {preference === null && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
            Auto
          </span>
        )}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={actionLabel}
      title={
        preference === null
          ? 'Following your system preference'
          : `Pinned to ${preference} mode`
      }
      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
    >
      {isDark ? <SunIcon /> : <MoonIcon />}
      <span>{shortLabel}</span>
      {preference === null && (
        <span className="ml-auto rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
          Auto
        </span>
      )}
    </button>
  )
}
