import type { ReactNode } from 'react'

export interface DataTableColumn<T> {
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
  headerClassName?: string
  cellClassName?: string
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[]
  rows: T[]
  getRowId: (row: T) => string
  loading?: boolean
  loadingLabel?: string
  emptyMessage?: string
  ariaLabel?: string
  minWidthClass?: string
  /** Optional row selection (renders checkbox column). */
  selectedIds?: ReadonlySet<string>
  onToggleRow?: (id: string) => void
  onToggleAll?: () => void
}

/**
 * Reusable, accessible data table with horizontal scroll on small screens,
 * loading and empty states. Pair with <Pagination /> for paged datasets.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  loading = false,
  loadingLabel = 'Loading…',
  emptyMessage = 'Nothing to show yet.',
  ariaLabel,
  minWidthClass = 'min-w-[760px]',
  selectedIds,
  onToggleRow,
  onToggleAll,
}: DataTableProps<T>) {
  const selectable = Boolean(onToggleRow)
  const colSpan = columns.length + (selectable ? 1 : 0)
  const allSelected =
    selectable &&
    rows.length > 0 &&
    rows.every((row) => selectedIds?.has(getRowId(row)))
  const someSelected =
    selectable &&
    rows.some((row) => selectedIds?.has(getRowId(row))) &&
    !allSelected

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table
          aria-label={ariaLabel}
          className={`w-full text-left text-sm ${minWidthClass}`}
        >
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              {selectable && (
                <th scope="col" className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all rows on this page"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected
                    }}
                    disabled={rows.length === 0 || loading}
                    onChange={() => onToggleAll?.()}
                    className="h-4 w-4 rounded border-slate-300 accent-slate-900 disabled:opacity-40"
                  />
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase ${column.headerClassName ?? ''}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={colSpan}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  {loadingLabel}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={colSpan}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={getRowId(row)}
                  className="transition-colors hover:bg-slate-50"
                >
                  {selectable && (
                    <td className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select row ${getRowId(row)}`}
                        checked={selectedIds?.has(getRowId(row)) ?? false}
                        onChange={() => onToggleRow?.(getRowId(row))}
                        className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                      />
                    </td>
                  )}
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`px-4 py-3 align-middle ${column.cellClassName ?? ''}`}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
