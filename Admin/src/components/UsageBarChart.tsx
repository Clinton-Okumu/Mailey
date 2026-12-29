export interface UsageBarPoint {
  label: string
  value: number
  tooltip: string
}

interface UsageBarChartProps {
  points: UsageBarPoint[]
  ariaLabel: string
  /** Show every Nth x-axis label to avoid crowding. */
  labelEvery?: number
  heightClass?: string
  /** Force a specific bar (index) to be highlighted instead of the peak. */
  highlightIndex?: number
}

/** Presentation-grade bar chart for daily or hourly usage spikes. */
export function UsageBarChart({
  points,
  ariaLabel,
  labelEvery = 1,
  heightClass = 'h-44',
  highlightIndex,
}: UsageBarChartProps) {
  const max = points.reduce((highest, point) => Math.max(highest, point.value), 0)
  const peakIndex = max > 0 ? points.findIndex((point) => point.value === max) : -1
  const focusedIndex =
    highlightIndex !== undefined && highlightIndex >= 0 && highlightIndex < points.length
      ? highlightIndex
      : peakIndex

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className={`flex items-end gap-[2px] sm:gap-1 ${heightClass}`}>
        {points.map((point, index) => {
          const isPeak = index === focusedIndex
          const heightPct =
            point.value <= 0 || max <= 0
              ? 0
              : Math.max(4, Math.round((point.value / max) * 100))
          return (
            <div
              key={`${point.label}-${index}`}
              className="flex h-full min-w-0 flex-1 items-end"
              title={point.tooltip}
            >
              <div
                className={`w-full rounded-t-sm transition-colors ${
                  isPeak
                    ? 'bg-slate-900'
                    : point.value > 0
                      ? 'bg-slate-400 hover:bg-slate-700'
                      : 'bg-slate-200'
                }`}
                style={{
                  height: point.value > 0 ? `${heightPct}%` : '2px',
                }}
              />
            </div>
          )
        })}
      </div>
      <div
        aria-hidden="true"
        className="mt-2 flex gap-[2px] text-[10px] text-slate-500 sm:gap-1"
      >
        {points.map((point, index) => (
          <span
            key={`${point.label}-label-${index}`}
            className="min-w-0 flex-1 truncate text-center"
          >
            {index % labelEvery === 0 ? point.label : ''}
          </span>
        ))}
      </div>
      <p className="sr-only">{ariaLabel}</p>
    </div>
  )
}
