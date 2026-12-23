import { useEffect, type RefObject } from 'react'

const ERROR_ANNOUNCER_ID = 'mailey-error-announcer'

function getAnnouncer(): HTMLElement {
  let el = document.getElementById(ERROR_ANNOUNCER_ID)
  if (!el) {
    el = document.createElement('div')
    el.id = ERROR_ANNOUNCER_ID
    el.setAttribute('aria-live', 'polite')
    el.setAttribute('aria-atomic', 'true')
    el.className = 'visually-hidden'
    document.body.append(el)
  }
  return el
}

function spokenText(node: HTMLElement): string {
  const copy = node.cloneNode(true) as HTMLElement
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove())
  copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
    n.replaceWith(`${n.getAttribute('aria-label')}: `)
  })
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function linkError(el: HTMLElement, errorId: string, shown: boolean) {
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId)
  if (shown) ids.push(errorId)
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '))
  else el.removeAttribute('aria-describedby')
}

/**
 * Keeps `aria-invalid` and `aria-describedby` in sync with the native
 * `:user-invalid` state, and announces errors through one polite live region.
 */
export function useUserInvalidSync(formRef: RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const form = formRef.current
    if (!form) return

    const flagged = new WeakSet<Element>()
    const announced = new WeakSet<Element>()
    let announceTimer: number | undefined
    let announcedField: HTMLElement | null = null

    const announceError = (el: HTMLElement) => {
      const errorId = el.dataset.error
      if (!errorId) return
      const error = document.getElementById(errorId)
      if (!error) return
      const announcer = getAnnouncer()
      const field = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      const label = field.labels?.[0]
        ? `${spokenText(field.labels[0] as HTMLElement)}: `
        : ''
      window.clearTimeout(announceTimer)
      announcer.textContent = ''
      announcedField = el
      // Wait until the screen reader has announced the field that receives focus next.
      announceTimer = window.setTimeout(() => {
        announcer.textContent = label + spokenText(error)
      }, 500)
    }

    const syncAria = (target: EventTarget | null, announce = false) => {
      if (!(target instanceof HTMLElement)) return
      if (!target.matches('input, select, textarea')) return
      const errorId = target.dataset.error
      const invalid = target.matches(':user-invalid')
      if (invalid) {
        if (announce && !announced.has(target)) {
          announceError(target)
          announced.add(target)
        }
        target.setAttribute('aria-invalid', 'true')
        if (errorId) linkError(target, errorId, true)
        flagged.add(target)
      } else if (flagged.has(target) || target.getAttribute('aria-invalid') !== 'true') {
        target.setAttribute('aria-invalid', 'false')
        if (errorId) linkError(target, errorId, false)
        flagged.delete(target)
        announced.delete(target)
        if (announcedField === target) {
          window.clearTimeout(announceTimer)
          const announcer = document.getElementById(ERROR_ANNOUNCER_ID)
          if (announcer) announcer.textContent = ''
        }
      }
    }

    form
      .querySelectorAll<HTMLElement>('input, select, textarea')
      .forEach((el) => syncAria(el))

    const onBlur = (e: FocusEvent) => syncAria(e.target, true)
    const onInput = (e: Event) => {
      if (e.target instanceof HTMLElement && e.target.hasAttribute('aria-invalid')) {
        syncAria(e.target)
      }
    }
    const onChange = (e: Event) => syncAria(e.target, true)
    const onInvalid = (e: Event) => {
      if (e.target instanceof HTMLElement) announced.add(e.target)
      syncAria(e.target)
    }
    const onReset = (e: Event) => {
      const target = e.target
      window.setTimeout(() => {
        if (target instanceof HTMLFormElement) {
          target
            .querySelectorAll<HTMLElement>('input, select, textarea')
            .forEach((el) => syncAria(el))
        }
      })
    }

    form.addEventListener('blur', onBlur, true)
    form.addEventListener('input', onInput)
    form.addEventListener('change', onChange, true)
    form.addEventListener('invalid', onInvalid, true)
    form.addEventListener('reset', onReset, true)

    return () => {
      window.clearTimeout(announceTimer)
      form.removeEventListener('blur', onBlur, true)
      form.removeEventListener('input', onInput)
      form.removeEventListener('change', onChange, true)
      form.removeEventListener('invalid', onInvalid, true)
      form.removeEventListener('reset', onReset, true)
    }
  }, [formRef])
}
