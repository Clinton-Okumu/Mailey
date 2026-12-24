import { Logo } from '../components/Logo'

export function Testimonial() {
  return (
    <section className="testimonial" aria-label="About Mailey">
      <div className="container testimonial-inner">
        <div className="testimonial-avatar" aria-hidden="true">
          <Logo />
        </div>
        <blockquote className="testimonial-quote">
          <p>
            &ldquo;Mailey is the smoothest way to receive contact form data
            without backend code or databases. It takes minutes to set up with
            basic HTML skills. A quick signup, no admin interface, no credit
            card details — just plug &amp; smile.&rdquo;
          </p>
        </blockquote>
        <p className="testimonial-author">
          <span>Mailey</span> · Form-to-email for modern static websites
        </p>
      </div>
    </section>
  )
}
