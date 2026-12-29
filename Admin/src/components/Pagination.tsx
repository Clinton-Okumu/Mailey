interface PaginationProps {
  /** Current 1-based page. */
  page: number
  /** Total number of pages (at least 1). */
  pageCount: number
  onPageChange: (page: number) => void
  /** Optional range summary; requires pageSize as well. */
  totalItems?: number
  pageSize?: number
  /** Narrow layout: Previous / Page X of Y / Next only. */
  compact?: boolean
  disabled?: boolean
  ariaLabel?: string
  className?: string
}

type PageItem = number | 'left-ellipsis' | 'right-ellipsis'

function getPageItems(page: number, pageCount: number): PageItem[] {
  if (pageCount <= 6) {
    return Array.from({ length: pageCount }, (_, index) => index + 1)
  }

  const pages = new Set<number>([1, pageCount])
  for (let p = page - 1; p <= page + 1; p++) {
    if (p > 1 && p < pageCount) pages.add(p)
  }
  if (page <= 3) {
    for (const p of [2, 3, 4]) {
      if (p < pageCount) pages.add(p)
    }
  }
  if (page >= pageCount - 2) {
    for (const p of [pageCount - 1, pageCount - 2, pageCount - 3]) {
      if (p > 1) pages.add(p)
    }
  }

  const sorted = Array.from(pages).sort((a, b) => a - b)
  const items: PageItem[] = []
  sorted.forEach((value, index) => {
    const previous = sorted[index - 1]
    if (previous !== undefined && value - previous > 1) {
      items.push(previous === 1 ? 'left-ellipsis' : 'right-ellipsis')
    }
    items.push(value)
  })
  return items
}

function ChevronLeft() {
  return (
    <svg
      aria-hidden="true"
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  )
}

function ChevronRight() {
  return (
    <svg
      aria-hidden="true"
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  )
}

const controlClass =
  'inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40'

export function Pagination({
  page,
  pageCount,
  onPageChange,
  totalItems,
  pageSize,
  compact = false,
  disabled = false,
  ariaLabel = 'Pagination',
  className = '',
}: PaginationProps) {
  const safePageCount = Math.max(1, pageCount)
  const currentPage = Math.min(Math.max(1, page), safePageCount)
  const isDisabled = disabled || safePageCount <= 1
  const hasSummary =
    !compact &&
    totalItems !== undefined &&
    pageSize !== undefined &&
    pageSize > 0
  const rangeStart =
    hasSummary && totalItems > 0 ? (currentPage - 1) * pageSize + 1 : 0
  const rangeEnd =
    hasSummary && totalItems
      ? Math.min(totalItems, currentPage * pageSize)
      : 0

  const goTo = (next: number) => {
    const target = Math.min(Math.max(1, next), safePageCount)
    if (!disabled && target !== currentPage) onPageChange(target)
  }

  return (
    <nav
      aria-label={ariaLabel}
      className={`flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2 ${className}`}
    >
      {hasSummary && (
        <span className="text-[11px] font-medium text-slate-500">
          {totalItems > 0
            ? `Showing ${rangeStart}–${rangeEnd} of ${totalItems}`
            : 'No results'}
        </span>
      )}

      {compact ? (
        <div className="flex w-full items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => goTo(currentPage - 1)}
            disabled={isDisabled || currentPage <= 1}
            aria-label="Previous page"
            className={controlClass}
          >
            <ChevronLeft />
            Prev
          </button>
          <span
            className="px-1 text-[11px] font-medium text-slate-500"
            aria-live="polite"
          >
            Page {currentPage} of {safePageCount}
          </span>
          <button
            type="button"
            onClick={() => goTo(currentPage + 1)}
            disabled={isDisabled || currentPage >= safePageCount}
            aria-label="Next page"
            className={controlClass}
          >
            Next
            <ChevronRight />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => goTo(currentPage - 1)}
            disabled={isDisabled || currentPage <= 1}
            aria-label="Previous page"
            className={`${controlClass} px-2`}
          >
            <ChevronLeft />
          </button>
          {getPageItems(currentPage, safePageCount).map((item) =>
            typeof item === 'number' ? (
              <button
                key={item}
                type="button"
                onClick={() => goTo(item)}
                disabled={disabled}
                aria-label={`Page ${item}`}
                aria-current={item === currentPage ? 'page' : undefined}
                className={`inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-2 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  item === currentPage
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item}
              </button>
            ) : (
              <span
                key={item}
                aria-hidden="true"
                className="px-1 text-[11px] text-slate-400"
              >
                …
              </span>
            ),
          )}
          <button
            type="button"
            onClick={() => goTo(currentPage + 1)}
            disabled={isDisabled || currentPage >= safePageCount}
            aria-label="Next page"
            className={`${controlClass} px-2`}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </nav>
  )
}
