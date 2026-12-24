import {
  ACCESS_KEY_SNIPPET,
  HOW_CODE,
  HOW_CODE_TABS,
} from '../data/content'
import { APP_URL, DOCS_URL } from '../lib/config'
import { ButtonLink } from '../components/Button'
import {
  CodeTabs,
  type CodeExampleTab,
} from '../components/CodeTabs'
import { HighlightedCode } from '../components/HighlightedCode'

const CODE_TABS: CodeExampleTab[] = HOW_CODE_TABS.map((tab) => ({
  id: tab.id,
  label: tab.label,
  icon: tab.icon,
  mode: HOW_CODE[tab.id].mode,
  code: HOW_CODE[tab.id].code,
}))

export function HowItWorks() {
  return (
    <section className="how" id="how-it-works" aria-labelledby="how-heading">
      <div className="container how-inner">
        <h2 id="how-heading" className="how-heading">
          How it works
        </h2>
        <p className="how-sub">
          Easy as 1 2 3. Just follow the steps and you&apos;re done
        </p>

        <ol className="how-steps">
          <li className="how-step">
            <span className="how-num" aria-hidden="true">
              1
            </span>
            <h3>Create Your Form</h3>
            <p>Verify your email and get a form access key.</p>
            <div className="create-card">
              <ButtonLink href={APP_URL} fullWidth>
                Create your form
              </ButtonLink>
              <p className="create-fineprint">
                By signing up, you agree to our{' '}
                <a href={`${APP_URL}/terms`}>terms</a> and{' '}
                <a href={`${APP_URL}/privacy`}>privacy policy</a> as well as give
                consent to reach you for marketing purposes.
              </p>
            </div>
          </li>

          <li className="how-step">
            <span className="how-num" aria-hidden="true">
              2
            </span>
            <h3>Create Contact Form</h3>
            <p>
              Create your contact form code using your favourite language.
              <br />
              Copy code below or get more examples in the docs.
            </p>

            <div className="how-code-block">
              <CodeTabs tabs={CODE_TABS} ariaLabel="Form code examples" />
              <div className="how-code-actions">
                <a className="how-pill" href={DOCS_URL}>
                  Show Advanced Example
                </a>
              </div>
            </div>
          </li>

          <li className="how-step">
            <span className="how-num" aria-hidden="true">
              3
            </span>
            <h3>Add Access Key</h3>
            <p>
              Replace with your access key to start receiving email submissions.
            </p>

            <div className="how-key-strip">
              <pre
                tabIndex={0}
                aria-label="Access key hidden input example"
              >
                <code>
                  <HighlightedCode code={ACCESS_KEY_SNIPPET} mode="html" />
                </code>
              </pre>
            </div>

            <ButtonLink href={DOCS_URL} className="how-docs-btn">
              See Detailed Docs
            </ButtonLink>
          </li>
        </ol>
      </div>
    </section>
  )
}
