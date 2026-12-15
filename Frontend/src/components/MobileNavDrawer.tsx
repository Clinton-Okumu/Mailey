import { useCallback, useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'

export interface MobileNavDrawerHandle {
  open: () => void
  close: () => void
}

interface MobileNavDrawerProps {
  id: string
  ref?: Ref<MobileNavDrawerHandle>
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

export function MobileNavDrawer({
  id,
  ref,
  onOpenChange,
  children,
}: MobileNavDrawerProps) {
  const drawerRef = useRef<HTMLDialogElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLElement>(null)

  const openDrawer = useCallback(async () => {
    const drawer = drawerRef.current
    const scroller = scrollerRef.current
    if (!drawer || !scroller || drawer.open) return

    drawer.showModal()

    if (!CSS.supports('scroll-initial-target', 'nearest')) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' })
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
    }

    scroller.scrollTo({ left: 0, behavior: 'auto' })
  }, [])

  const closeDrawer = useCallback(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' })
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      open: () => {
        void openDrawer()
      },
      close: closeDrawer,
    }),
    [openDrawer, closeDrawer],
  )

  useEffect(() => {
    const drawer = drawerRef.current
    const scroller = scrollerRef.current
    const sheet = sheetRef.current
    if (!drawer || !scroller || !sheet) return

    const visibleThreshold = 1 / Math.max(window.innerWidth, 1)

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)
        if (!entry) return
        if (entry.intersectionRatio < visibleThreshold) {
          if (drawer.open) drawer.close()
          onOpenChange(false)
        }
        if (entry.intersectionRatio === 1) {
          onOpenChange(true)
        }
      },
      { root: drawer, threshold: [visibleThreshold, 1] },
    )
    observer.observe(sheet)

    // Backdrop fade fallback when scroll-driven animations are not supported.
    const supportsScrollTimeline = CSS.supports('animation-timeline: scroll()')
    const handleScroll = () => {
      if (sheet.offsetWidth === 0) return
      const ratio = Math.max(
        0,
        Math.min(1, 1 - scroller.scrollLeft / sheet.offsetWidth),
      )
      drawer.style.setProperty('--drawer-backdrop', String(ratio))
    }
    if (!supportsScrollTimeline) {
      scroller.addEventListener('scroll', handleScroll, { passive: true })
    }

    // Tap dimmed area outside the sheet to slide out.
    const handleDialogClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !sheet.contains(event.target)) {
        closeDrawer()
      }
    }

    // Intercept Escape to slide out smoothly instead of snapping shut.
    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault()
        closeDrawer()
      }
    }

    drawer.addEventListener('click', handleDialogClick)
    drawer.addEventListener('cancel', handleCancel)

    return () => {
      observer.disconnect()
      if (!supportsScrollTimeline) {
        scroller.removeEventListener('scroll', handleScroll)
      }
      drawer.removeEventListener('click', handleDialogClick)
      drawer.removeEventListener('cancel', handleCancel)
    }
  }, [closeDrawer, onOpenChange])

  return (
    <dialog
      ref={drawerRef}
      id={id}
      aria-label="Navigation menu"
      className="Drawer lg:hidden"
    >
      <div ref={scrollerRef} className="Drawer-scroller">
        <nav
          ref={sheetRef}
          className="Drawer-sheet border-r border-slate-200 bg-white text-slate-900 shadow-2xl"
        >
          <div className="flex items-center justify-end border-b border-slate-100 px-3 py-2.5">
            <button
              type="button"
              autoFocus
              onClick={closeDrawer}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
          <div className="flex flex-1 flex-col">{children}</div>
        </nav>
      </div>
    </dialog>
  )
}
