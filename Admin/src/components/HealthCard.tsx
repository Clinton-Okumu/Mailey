import type { CheckState } from '../lib/useAdminOverview'

export interface HealthCardData {
  key: string
  title: string
  state: CheckState
  okLabel: string
  downLabel: string
  detail: string
}

const healthTone: Record<CheckState, { pill: string; dot: string }> = {
  ok: {
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    dot: 'bg-emerald-700',
  },
  down: {
    pill: 'border-red-200 bg-red-50 text-red-700',
    dot: 'bg-red-700',
  },
  checking: {
    pill: 'border-slate-200 bg-slate-50 text-slate-600',
    dot: 'bg-slate-400',
  },
}

export function HealthCard({ card }: { card: HealthCardData }) {
  const tone = healthTone[card.state]
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {card.title}
        </h3>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tone.pill}`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${tone.dot}`}
          />
          {card.state === 'checking'
            ? 'Checking…'
            : card.state === 'ok'
              ? card.okLabel
              : card.downLabel}
        </span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">{card.detail}</p>
    </article>
  )
}
