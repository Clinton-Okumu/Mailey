import { FAQS } from '../data/content'

export function Faq() {
  return (
    <section className="faq-section" id="faq" aria-labelledby="faq-heading">
      <div className="container faq-inner">
        <h2 id="faq-heading" className="faq-title">
          FAQ
        </h2>
        <p className="faq-subtitle">Frequently Asked Questions</p>

        <div className="faq-list">
          {FAQS.map((item) => (
            <details key={item.q} className="faq-item">
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
