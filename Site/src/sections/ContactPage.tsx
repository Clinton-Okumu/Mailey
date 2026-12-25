import { useState, type FormEvent } from 'react'
import { APP_URL, CONTACT_ACCESS_KEY, DOCS_URL, ENDPOINT } from '../lib/config'
import { Button } from '../components/Button'

type FormStatus = 'idle' | 'sending' | 'sent' | 'error'

class SubmitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SubmitError'
  }
}

function fallbackErrorMessage(status: number): string {
  if (status === 400) return 'Please check the form fields and try again.'
  if (status === 401)
    return 'This contact form is not configured correctly. Please try again later.'
  if (status === 403)
    return 'This contact form is currently unavailable. Please try again later.'
  if (status === 413)
    return 'Your message is too long. Please shorten it and try again.'
  if (status === 429)
    return 'Too many messages have been sent. Please wait a moment and try again.'
  if (status >= 500)
    return 'The contact service is temporarily unavailable. Please try again shortly.'
  return 'Could not send your message right now. Please try again.'
}

export function ContactPage() {
  const [heading, setHeading] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<FormStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (status === 'sending') return

    const form = event.currentTarget
    const honeypotField = form.elements.namedItem('_gotcha')
    const honeypotValue =
      honeypotField instanceof HTMLInputElement ? honeypotField.value : ''

    if (!CONTACT_ACCESS_KEY) {
      setStatus('error')
      setError(
        'The contact form is not configured yet. Add VITE_CONTACT_ACCESS_KEY to Site/.env.local.',
      )
      return
    }

    setStatus('sending')
    setError(null)

    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          accessKey: CONTACT_ACCESS_KEY,
          heading: heading.trim(),
          message: message.trim(),
          _gotcha: honeypotValue,
        }),
      })

      let data: Record<string, unknown> = {}
      try {
        data = (await res.json()) as Record<string, unknown>
      } catch {
        // non-JSON response
      }

      if (!res.ok || data.success !== true) {
        const serverError =
          typeof data.error === 'string' && data.error.trim() !== ''
            ? data.error.trim()
            : fallbackErrorMessage(res.status)
        throw new SubmitError(serverError)
      }

      form.reset()
      setHeading('')
      setMessage('')
      setStatus('sent')
    } catch (err) {
      setStatus('error')
      setError(
        err instanceof SubmitError
          ? err.message
          : 'Could not reach the contact service. Please check your connection and try again.',
      )
    }
  }

  return (
    <div className="contact-page">
      <div className="container contact-inner">
        <header className="contact-header">
          <h1>Contact Us</h1>
          <p>
            Questions about Mailey, or need a hand wiring your form? Get in
            touch — we usually reply by email.
          </p>
        </header>

        <form
          className="contact-form-card"
          action={ENDPOINT}
          method="POST"
          aria-labelledby="contact-form-heading"
          onSubmit={(e) => void handleSubmit(e)}
        >
          <h2 id="contact-form-heading">Send us a message</h2>

          {status === 'error' && error && (
            <p role="alert" aria-live="assertive" className="form-alert">
              {error}
            </p>
          )}
          {status === 'sent' && (
            <p role="status" aria-live="polite" className="form-success">
              Thanks! Your message has been sent. We&apos;ll get back to you by
              email.
            </p>
          )}

          <div className="form-field">
            <label htmlFor="contact-heading">
              Heading <span className="req" aria-hidden="true">*</span>
              <span className="visually-hidden"> (required)</span>
            </label>
            <input
              id="contact-heading"
              name="heading"
              type="text"
              required
              maxLength={200}
              value={heading}
              onChange={(e) => {
                setHeading(e.target.value)
                if (status === 'sent') setStatus('idle')
              }}
              placeholder="How can we help?"
              enterKeyHint="next"
            />
          </div>

          <div className="form-field">
            <label htmlFor="contact-message">
              Message <span className="req" aria-hidden="true">*</span>
              <span className="visually-hidden"> (required)</span>
            </label>
            <textarea
              id="contact-message"
              name="message"
              required
              rows={6}
              maxLength={10000}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value)
                if (status === 'sent') setStatus('idle')
              }}
              placeholder="Write your message..."
              enterKeyHint="send"
            />
          </div>

          <div className="honeypot" aria-hidden="true">
            <label htmlFor="contact-gotcha">Leave this field empty</label>
            <input
              id="contact-gotcha"
              type="text"
              name="_gotcha"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>
          <input
            type="hidden"
            name="accessKey"
            value={CONTACT_ACCESS_KEY}
          />

          <div className="contact-form-actions">
            <Button
              type="submit"
              disabled={status === 'sending'}
              aria-busy={status === 'sending'}
            >
              {status === 'sending' ? 'Sending...' : 'Send message'}
            </Button>
            {!CONTACT_ACCESS_KEY && (
              <p className="form-hint">
                Contact form key missing: set{' '}
                <code>VITE_CONTACT_ACCESS_KEY</code> in{' '}
                <code>Site/.env.local</code> or{' '}
                <a href={APP_URL}>configure a form</a>.
              </p>
            )}
          </div>
        </form>

        <div className="contact-help">
          <p>
            Looking for quick answers? Read the{' '}
            <a href="/#faq">FAQ</a>, browse <a href="/features">Features</a>, or
            open the <a href={DOCS_URL}>Documentation</a>.
          </p>
        </div>
      </div>
    </div>
  )
}
