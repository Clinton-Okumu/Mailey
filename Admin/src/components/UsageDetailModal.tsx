import { useEffect, useState } from 'react'
import {
  api,
  ApiError,
  type AdminUsageRow,
  type UserUsageResponse,
} from '../lib/api'
import { formatDate } from '../lib/format'
import { ModalDialog } from './ModalDialog'
import { UsageBarChart, type UsageBarPoint } from './UsageBarChart'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

const selectClass =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition focus:border-slate-900'

interface UsageDetailModalProps {
  row: AdminUsageRow
  onClose: () => void
}

interface UtcPeriod {
  year: number
  month: number
}

function initialUtcPeriod(): UtcPeriod {
  const current = new Date()
  return {
    year: current.getUTCFullYear(),
    month: current.getUTCMonth() + 1,
  }
}

export function UsageDetailModal({ row, onClose }: UsageDetailModalProps) {
  const [initial] = useState(initialUtcPeriod)
  const [year, setYear] = useState(initial.year)
  const [month, setMonth] = useState(initial.month)
  const [day, setDay] = useState<number | ''>('')
  const [data, setData] = useState<UserUsageResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const monthDays = daysInMonth(year, month)

  useEffect(() => {
    let cancelled = false
    api
      .adminUserUsage(row.id, {
        year,
        month,
        ...(day === '' ? {} : { day }),
      })
      .then((res) => {
        if (cancelled) return
        setData(res)
        setError(null)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(
          err instanceof ApiError ? err.message : 'Failed to load usage.',
        )
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [row.id, year, month, day])

  const yearOptions = Array.from(
    new Set([initial.year, year, ...(data?.years ?? [])]),
  ).sort((a, b) => b - a)

  const handleYearChange = (next: number) => {
    setLoading(true)
    setYear(next)
    if (day !== '' && day > daysInMonth(next, month)) setDay('')
  }

  const handleMonthChange = (next: number) => {
    setLoading(true)
    setMonth(next)
    if (day !== '' && day > daysInMonth(year, next)) setDay('')
  }

  const handleDayChange = (next: number | '') => {
    setLoading(true)
    setDay(next)
  }

  const daily = data?.daily ?? []
  const peakDay = daily.reduce(
    (best, entry) => (entry.count > best.count ? entry : best),
    { date: '', count: 0, spam: 0 },
  )
  const dailyPoints: UsageBarPoint[] = daily.map((entry) => ({
    label: String(Number(entry.date.slice(8, 10))),
    value: entry.count,
    tooltip: `${formatDate(entry.date)} — ${entry.count} submission${entry.count === 1 ? '' : 's'}${entry.spam > 0 ? ` (${entry.spam} spam)` : ''}`,
  }))

  const hourly = data?.hourly ?? []
  const peakHour = hourly.reduce(
    (best, entry) => (entry.count > best.count ? entry : best),
    { hour: 0, count: 0, spam: 0 },
  )
  const hourlyPoints: UsageBarPoint[] = hourly.map((entry) => ({
    label: pad2(entry.hour),
    value: entry.count,
    tooltip: `${pad2(entry.hour)}:00–${pad2(entry.hour)}:59 UTC — ${entry.count} submission${entry.count === 1 ? '' : 's'}`,
  }))
  const selectedDayTotal = hourly.reduce((sum, entry) => sum + entry.count, 0)
  const selectedDaySpam = hourly.reduce((sum, entry) => sum + entry.spam, 0)
  const averagePerDay =
    monthDays > 0 ? (data?.monthly_total ?? 0) / monthDays : 0
  const selectedDateLabel =
    day === '' ? '' : `${MONTH_NAMES[month - 1]} ${day}, ${year}`

  return (
    <ModalDialog
      open
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      title={`Usage — ${row.full_name || row.email}`}
      description="Submission activity over time. All buckets are in UTC."
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="usage-year"
              className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
            >
              Year
            </label>
            <select
              id="usage-year"
              value={year}
              onChange={(e) => handleYearChange(Number(e.target.value))}
              className={selectClass}
            >
              {yearOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="usage-month"
              className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
            >
              Month
            </label>
            <select
              id="usage-month"
              value={month}
              onChange={(e) => handleMonthChange(Number(e.target.value))}
              className={selectClass}
            >
              {MONTH_NAMES.map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="usage-day"
              className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
            >
              Day
            </label>
            <select
              id="usage-day"
              value={day}
              onChange={(e) =>
                handleDayChange(
                  e.target.value === '' ? '' : Number(e.target.value),
                )
              }
              className={selectClass}
            >
              <option value="">All days</option>
              {Array.from({ length: monthDays }, (_, index) => index + 1).map(
                (value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        {loading && !data ? (
          <p
            role="status"
            className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500"
          >
            Loading usage…
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {day === '' ? (
                <>
                  <Metric
                    label={`${MONTH_NAMES[month - 1]} total`}
                    value={(data?.monthly_total ?? 0).toLocaleString()}
                  />
                  <Metric
                    label="Avg / day"
                    value={averagePerDay.toFixed(1)}
                  />
                  <Metric
                    label="Peak day"
                    value={
                      peakDay.count > 0
                        ? formatDate(peakDay.date)
                        : '—'
                    }
                    hint={
                      peakDay.count > 0
                        ? `${peakDay.count} submission${peakDay.count === 1 ? '' : 's'}`
                        : undefined
                    }
                  />
                  <Metric
                    label="Spam flagged"
                    value={daily
                      .reduce((sum, entry) => sum + entry.spam, 0)
                      .toLocaleString()}
                  />
                </>
              ) : (
                <>
                  <Metric
                    label="Day total"
                    value={selectedDayTotal.toLocaleString()}
                  />
                  <Metric
                    label="Peak hour"
                    value={
                      peakHour.count > 0
                        ? `${pad2(peakHour.hour)}:00 UTC`
                        : '—'
                    }
                    hint={
                      peakHour.count > 0
                        ? `${peakHour.count} submission${peakHour.count === 1 ? '' : 's'}`
                        : undefined
                    }
                  />
                  <Metric
                    label="Spam flagged"
                    value={selectedDaySpam.toLocaleString()}
                  />
                  <Metric
                    label="Day"
                    value={selectedDateLabel}
                  />
                </>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">
                {day === ''
                  ? `Daily submissions — ${MONTH_NAMES[month - 1]} ${year}`
                  : `Hourly submissions — ${selectedDateLabel}`}
              </h3>
              {day === '' ? (
                <UsageBarChart
                  points={dailyPoints}
                  ariaLabel={`Daily submission counts for ${MONTH_NAMES[month - 1]} ${year}. Peak day: ${peakDay.date || 'none'} with ${peakDay.count} submissions.`}
                  labelEvery={5}
                />
              ) : (
                <UsageBarChart
                  points={hourlyPoints}
                  ariaLabel={`Hourly submission counts for ${selectedDateLabel}. Peak hour: ${peakHour.hour}:00 UTC with ${peakHour.count} submissions.`}
                  labelEvery={3}
                />
              )}
              <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-sm bg-slate-900"
                  />
                  Peak
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-sm bg-slate-400"
                  />
                  Submissions
                </span>
                <span>UTC time buckets. Hover a bar for the exact count.</span>
              </div>
            </div>
          </>
        )}
      </div>
    </ModalDialog>
  )
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        {label}
      </p>
      <p className="mt-1.5 truncate text-xl font-bold tracking-tight text-slate-900 tabular-nums">
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>}
    </div>
  )
}
