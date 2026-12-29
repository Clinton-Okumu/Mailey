import { useEffect, useState } from 'react'
import { HealthCard, type HealthCardData } from '../components/HealthCard'
import { StatCard, type StatCardData } from '../components/StatCard'
import { UsageBarChart, type UsageBarPoint } from '../components/UsageBarChart'
import {
  api,
  ApiError,
  type SecurityOverviewResponse,
  type SecuritySeriesResponse,
} from '../lib/api'
import {
  formatDayKey,
  formatMonthKey,
  formatPct,
  pct,
} from '../lib/format'
import { useAdminOverview } from '../lib/useAdminOverview'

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

function bucketDisplay(key: string, granularity: string): string {
  if (granularity === 'month') return formatMonthKey(key)
  if (granularity === 'day') return formatDayKey(key)
  return key
}

const selectClass =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition focus:border-slate-900 disabled:cursor-not-allowed disabled:opacity-60'

export function SecurityPage() {
  const { backendState, dbState, latencyMs, online } = useAdminOverview()
  const [data, setData] = useState<SecurityOverviewResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [seriesYear, setSeriesYear] = useState<number | null>(null)
  const [seriesMonth, setSeriesMonth] = useState<number | null>(null)
  const [seriesDay, setSeriesDay] = useState<number | ''>('')
  const [series, setSeries] = useState<SecuritySeriesResponse | null>(null)
  const [seriesLoading, setSeriesLoading] = useState(true)
  const [seriesError, setSeriesError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .adminSecurity()
      .then((res) => {
        if (cancelled) return
        setData(res)
        setError(null)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(
          err instanceof ApiError
            ? err.message
            : 'Failed to load security overview.',
        )
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    api
      .securitySubmissions({
        ...(seriesYear !== null ? { year: seriesYear } : {}),
        ...(seriesMonth !== null ? { month: seriesMonth } : {}),
      })
      .then((res) => {
        if (cancelled) return
        setSeries(res)
        setSeriesError(null)
        setSeriesLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setSeriesError(
          err instanceof ApiError
            ? err.message
            : 'Failed to load submission history.',
        )
        setSeriesLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [seriesYear, seriesMonth])

  const handleYearChange = (value: string) => {
    setSeriesLoading(true)
    setSeriesError(null)
    setSeriesDay('')
    if (value === '') {
      setSeriesYear(null)
      setSeriesMonth(null)
    } else {
      setSeriesYear(Number(value))
      setSeriesMonth(null)
    }
  }

  const handleMonthChange = (value: string) => {
    setSeriesLoading(true)
    setSeriesError(null)
    setSeriesDay('')
    setSeriesMonth(value === '' ? null : Number(value))
  }

  const secureContext =
    typeof window === 'undefined' ? true : window.isSecureContext
  const frontendSecure = online && secureContext

  const securityCards: HealthCardData[] = [
    {
      key: 'admin',
      title: 'Admin',
      state: 'ok',
      okLabel: 'Operational',
      downLabel: 'Unavailable',
      detail: 'Session verified — the admin API accepted this account.',
    },
    {
      key: 'database',
      title: 'Database',
      state: dbState,
      okLabel: 'Operational',
      downLabel: 'Unavailable',
      detail:
        dbState === 'ok'
          ? 'Postgres is responding to health checks.'
          : dbState === 'checking'
            ? 'Checking Postgres connectivity…'
            : 'Could not reach Postgres.',
    },
    {
      key: 'frontend',
      title: 'Frontend',
      state: frontendSecure ? 'ok' : 'down',
      okLabel: 'Operational',
      downLabel: online ? 'Insecure' : 'Offline',
      detail: frontendSecure
        ? 'Admin console is loaded in a secure context and the device is online.'
        : online
          ? 'This page is not running in a secure (HTTPS) context.'
          : 'This device reports no network connection.',
    },
    {
      key: 'backend',
      title: 'Backend',
      state: backendState,
      okLabel: 'Operational',
      downLabel: 'Unavailable',
      detail:
        backendState === 'ok'
          ? latencyMs !== null
            ? `Mailey API responding in ${latencyMs} ms.`
            : 'Mailey API is responding.'
          : backendState === 'checking'
            ? 'Checking the Mailey API…'
            : 'Could not reach the Mailey API.',
    },
  ]

  const quotaLimit = data?.quota_limit ?? 0
  const quotaUsed = data?.quota_used ?? 0
  const quotaPct = pct(quotaUsed, quotaLimit)
  const resendCap = data?.resend_monthly_cap ?? 3000
  const resendDailyCap = data?.resend_daily_cap ?? 100
  const thisMonth = data?.submissions_this_month ?? 0
  const resendPct = pct(thisMonth, resendCap)
  const submissionsTotal = data?.submissions_total ?? 0
  const spamTotal = data?.spam_blocked_total ?? 0
  const spamThisMonth = data?.spam_blocked_this_month ?? 0
  const spamRate = pct(spamTotal, submissionsTotal)

  const capCards: StatCardData[] = [
    {
      label: 'Submission quota (this month)',
      display: data
        ? `${quotaUsed.toLocaleString()} / ${quotaLimit.toLocaleString()}`
        : '—',
      hint: data
        ? quotaLimit > 0
          ? `${formatPct(quotaPct)}% of the combined monthly account quota is used`
          : 'No accounts with a monthly quota yet'
        : 'Monthly quota across all accounts',
      progress: data
        ? quotaLimit > 0
          ? Math.min(100, quotaPct)
          : 0
        : undefined,
    },
    {
      label: 'Resend email cap (this month)',
      display: data
        ? `${thisMonth.toLocaleString()} / ${resendCap.toLocaleString()}`
        : '—',
      hint: data
        ? `Estimated from accepted submissions · Resend cap ${resendCap.toLocaleString()}/month, ${resendDailyCap}/day`
        : 'Estimated from this month’s accepted submissions',
      progress: data ? Math.min(100, resendPct) : undefined,
    },
    {
      label: 'Spam blocked',
      display: data ? spamTotal.toLocaleString() : '—',
      hint: data
        ? `${formatPct(spamRate)}% of all submissions blocked · ${spamThisMonth.toLocaleString()} this month`
        : 'Blocked spam submissions',
    },
  ]

  // Series drill-down (all-time years → months → days)
  const granularity = series?.granularity ?? 'year'
  const buckets = series?.series ?? []
  const years = series?.years ?? []
  const maxDayCount =
    seriesYear !== null && seriesMonth !== null
      ? daysInMonth(seriesYear, seriesMonth)
      : 0

  const seriesPoints: UsageBarPoint[] = buckets.map((bucket) => {
    let label = bucket.key
    if (granularity === 'month') {
      label = formatMonthKey(bucket.key).slice(0, 3)
    } else if (granularity === 'day') {
      label = String(Number(bucket.key.slice(8, 10)))
    }
    return {
      label,
      value: bucket.count,
      tooltip: `${bucketDisplay(bucket.key, granularity)} — ${bucket.count} submission${bucket.count === 1 ? '' : 's'}, ${bucket.spam} spam blocked`,
    }
  })

  const peakBucket = buckets.reduce(
    (best, bucket) => (bucket.count > best.count ? bucket : best),
    { key: '', count: 0, spam: 0 },
  )
  const selectedBucket =
    granularity === 'day' && seriesDay !== '' && buckets[seriesDay - 1]
      ? buckets[seriesDay - 1]
      : null
  const highlightIndex =
    selectedBucket !== null && seriesDay !== '' ? seriesDay - 1 : undefined

  const periodLabel =
    seriesYear === null
      ? 'All time'
      : seriesMonth === null
        ? `All months of ${seriesYear}`
        : seriesDay === ''
          ? `${MONTH_NAMES[seriesMonth - 1]} ${seriesYear}`
          : `${MONTH_NAMES[seriesMonth - 1]} ${seriesDay}, ${seriesYear}`

  const seriesCards: StatCardData[] = series
    ? [
        {
          label: 'Submissions in view',
          display: series.total.toLocaleString(),
          hint: periodLabel,
        },
        {
          label: 'Spam blocked in view',
          display: series.spam_total.toLocaleString(),
          hint: `${formatPct(pct(series.spam_total, series.total))}% of submissions in view`,
        },
        selectedBucket
          ? {
              label: `Selected day — ${formatDayKey(selectedBucket.key)}`,
              display: selectedBucket.count.toLocaleString(),
              hint: `${selectedBucket.spam.toLocaleString()} spam blocked`,
            }
          : {
              label:
                granularity === 'year'
                  ? 'Peak year'
                  : granularity === 'month'
                    ? 'Peak month'
                    : 'Peak day',
              display: peakBucket.count > 0 ? peakBucket.count.toLocaleString() : '—',
              hint:
                peakBucket.count > 0
                  ? `${bucketDisplay(peakBucket.key, granularity)} · ${peakBucket.spam.toLocaleString()} spam blocked`
                  : 'No submissions in this view',
            },
      ]
    : []

  const highlightLegend =
    selectedBucket !== null
      ? 'Selected day'
      : granularity === 'year'
        ? 'Peak year'
        : granularity === 'month'
          ? 'Peak month'
          : 'Peak day'

  return (
    <>
      <section aria-labelledby="security-status-heading">
        <h2
          id="security-status-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          Security status
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Live checks for the admin console and the services behind it.
        </p>
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {securityCards.map((card) => (
            <HealthCard key={card.key} card={card} />
          ))}
        </div>
      </section>

      <section aria-labelledby="security-caps-heading" className="mt-10">
        <h2
          id="security-caps-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          Monthly caps &amp; spam
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Submission quota, Resend free-tier limits, and spam blocked totals.
        </p>
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            Could not load security metrics: {error}
          </p>
        )}
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {capCards.map((stat) => (
            <StatCard key={stat.label} stat={stat} />
          ))}
        </div>
      </section>

      <section aria-labelledby="security-history-heading" className="mt-10">
        <h2
          id="security-history-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          Submission history
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          All-time submissions by year — drill into a year, month, and day to
          pinpoint spikes. All buckets are in UTC.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:max-w-2xl">
          <div>
            <label
              htmlFor="security-year"
              className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
            >
              Year
            </label>
            <select
              id="security-year"
              value={seriesYear ?? ''}
              onChange={(e) => handleYearChange(e.target.value)}
              className={selectClass}
            >
              <option value="">All years</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="security-month"
              className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
            >
              Month
            </label>
            <select
              id="security-month"
              value={seriesMonth ?? ''}
              disabled={seriesYear === null}
              onChange={(e) => handleMonthChange(e.target.value)}
              className={selectClass}
            >
              <option value="">
                {seriesYear === null ? 'Pick a year first' : 'All months'}
              </option>
              {MONTH_NAMES.map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="security-day"
              className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
            >
              Day
            </label>
            <select
              id="security-day"
              value={seriesDay}
              disabled={maxDayCount === 0}
              onChange={(e) =>
                setSeriesDay(
                  e.target.value === '' ? '' : Number(e.target.value),
                )
              }
              className={selectClass}
            >
              <option value="">
                {maxDayCount === 0 ? 'Pick a month first' : 'All days'}
              </option>
              {Array.from({ length: maxDayCount }, (_, index) => index + 1).map(
                (day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        {seriesError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            Could not load submission history: {seriesError}
          </p>
        )}

        {seriesLoading && !series ? (
          <p
            role="status"
            className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500"
          >
            Loading submission history…
          </p>
        ) : series ? (
          <>
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {seriesCards.map((stat) => (
                <StatCard key={stat.label} stat={stat} />
              ))}
            </div>

            {buckets.length === 0 ? (
              <p className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No submissions recorded yet.
              </p>
            ) : (
              <div className="mt-5">
                <UsageBarChart
                  points={seriesPoints}
                  labelEvery={granularity === 'day' ? 5 : 1}
                  heightClass="h-56"
                  highlightIndex={highlightIndex}
                  ariaLabel={`Global submissions for ${periodLabel}. Total ${series.total} submissions, ${series.spam_total} spam blocked. Peak ${granularity}: ${peakBucket.key ? bucketDisplay(peakBucket.key, granularity) : 'none'} with ${peakBucket.count} submissions.`}
                />
                <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-sm bg-slate-900"
                    />
                    {highlightLegend}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-sm bg-slate-400"
                    />
                    Submissions
                  </span>
                  {peakBucket.count > 0 && (
                    <span>
                      Peak {granularity}: {bucketDisplay(peakBucket.key, granularity)}{' '}
                      · {peakBucket.count.toLocaleString()} submission
                      {peakBucket.count === 1 ? '' : 's'} ({peakBucket.spam.toLocaleString()} spam blocked)
                    </span>
                  )}
                  {selectedBucket && (
                    <span>
                      Selected day: {formatDayKey(selectedBucket.key)} ·{' '}
                      {selectedBucket.count.toLocaleString()} submission
                      {selectedBucket.count === 1 ? '' : 's'} ({selectedBucket.spam.toLocaleString()} spam blocked)
                    </span>
                  )}
                  <span>Hover a bar for exact counts. Day is the lowest drill-down level.</span>
                </div>
              </div>
            )}
          </>
        ) : null}
      </section>
    </>
  )
}
