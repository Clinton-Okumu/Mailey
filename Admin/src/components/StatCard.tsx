export interface StatSegment {
  label: string
  value: number
  barClass: string
}

export interface StatCardData {
  label: string
  display: string
  hint: string
  progress?: number
  split?: StatSegment[]
}

export function StatCard({ stat }: { stat: StatCardData }) {
  const splitTotal =
    stat.split?.reduce((sum, segment) => sum + segment.value, 0) ?? 0

  return (
    <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6">
      <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
        {stat.label}
      </h3>
      <p className="mt-3 text-4xl font-bold tracking-tight text-slate-900 tabular-nums">
        {stat.display}
      </p>
      <p className="mt-2 text-xs text-slate-500">{stat.hint}</p>

      {stat.progress !== undefined && (
        <div
          role="progressbar"
          aria-label={`${stat.label} used`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(stat.progress)}
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className="h-full rounded-full bg-slate-900"
            style={{ width: `${Math.max(2, stat.progress)}%` }}
          />
        </div>
      )}

      {stat.split && splitTotal > 0 && (
        <div
          role="img"
          aria-label={stat.hint}
          className="mt-4 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
        >
          {stat.split.map((segment) =>
            segment.value > 0 ? (
              <div
                key={segment.label}
                title={`${segment.label}: ${segment.value.toLocaleString()}`}
                className={`h-full ${segment.barClass}`}
                style={{
                  width: `${(segment.value / splitTotal) * 100}%`,
                }}
              />
            ) : null,
          )}
        </div>
      )}
    </article>
  )
}
