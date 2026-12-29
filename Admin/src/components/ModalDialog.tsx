import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react'

// Runs before the browser paints so the native dialog is modal immediately on open.
const useBeforePaint =
  typeof window === 'undefined' ? useEffect : useLayoutEffect

interface ModalDialogProps {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  maxWidthClass?: string
  children: ReactNode
}

export function ModalDialog({
  open,
  title,
  description,
  onClose,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useBeforePaint(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g. Safari).
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if ('closedBy' in HTMLDialogElement.prototype) return

    const handleClick = (event: MouseEvent) => {
      if (event.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      const isInsideContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width

      if (!isInsideContent) {
        dialog.close()
      }
    }

    dialog.addEventListener('click', handleClick)
    return () => dialog.removeEventListener('click', handleClick)
  }, [])

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-modal="true"
      aria-labelledby={titleId}
      onClose={onClose}
      className={`ModalDialog m-auto max-h-[min(90dvh,calc(100dvh-1.5rem))] w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain sm:max-h-[min(88dvh,calc(100dvh-2rem))] sm:w-[calc(100%-2rem)] ${maxWidthClass} rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4">
        <div className="min-w-0">
          <h2
            id={titleId}
            className="text-base font-semibold text-slate-900 sm:text-lg"
          >
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close dialog"
          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
          </svg>
        </button>
      </div>
      <div className="px-4 py-4 sm:px-6 sm:py-5">{children}</div>
    </dialog>
  )
}
