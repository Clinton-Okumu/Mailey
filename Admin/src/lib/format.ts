export const NEON_FREE_STORAGE_BYTES = 1024 ** 3 // 1 GiB Neon free-tier storage

export function formatStorage(bytes: number | undefined): string {
  if (bytes === undefined) return '—'
  const mb = bytes / 1024 ** 2
  if (mb < 1) return `${Math.max(0, Math.round(bytes / 1024))} KB`
  if (mb < 1024) return `${mb.toFixed(1)} MB`
  return `${(bytes / NEON_FREE_STORAGE_BYTES).toFixed(2)} GB`
}

export function pct(part: number, total: number): number {
  return total > 0 ? (part / total) * 100 : 0
}

export function formatPct(value: number): string {
  return `${value.toFixed(1)}%`
}

const dateFormatter = new Intl.DateTimeFormat('en', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
})

export function formatDate(value: string | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return dateFormatter.format(date)
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/** Formats a YYYY-MM bucket as a compact label like "Jan 26". */
export function formatMonthKey(key: string): string {
  const [year, month] = key.split('-')
  const index = Number(month) - 1
  if (!year || index < 0 || index > 11) return key
  return `${MONTH_SHORT[index]} ${year.slice(2)}`
}

/** Formats a YYYY-MM-DD key as "Dec 26, 2026" without timezone drift. */
export function formatDayKey(key: string): string {
  const [year, month, day] = key.split('-')
  const index = Number(month) - 1
  if (!year || !day || index < 0 || index > 11) return key
  return `${MONTH_SHORT[index]} ${Number(day)}, ${year}`
}
