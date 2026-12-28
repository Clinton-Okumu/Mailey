import { useEffect, type ReactNode } from 'react'
import { setSeo } from '../lib/seo'
import { MaileyLogo } from './MaileyLogo'
import { ThemeToggle } from './ThemeToggle'

export type LegalKind = 'terms' | 'privacy'

interface LegalSection {
  id: string
  title: string
  body: ReactNode
}

const CONTACT_EMAIL = 'forms@mailey-mail.co.ke'
const LAST_UPDATED = 'December 23, 2026'

const linkClass =
  'font-semibold text-slate-800 underline decoration-slate-300 underline-offset-2 hover:text-slate-950'
const listClass = 'list-disc space-y-1.5 pl-5'

const termsSections: LegalSection[] = [
  {
    id: 'acceptance',
    title: '1. Acceptance of these terms',
    body: (
      <>
        <p>
          These Terms of Service (&ldquo;Terms&rdquo;) govern your use of
          Mailey, including the dashboard, the public form submission endpoint,
          and any related tools (together, the &ldquo;Service&rdquo;). By
          creating an account or using the Service, you agree to these Terms.
          If you do not agree, please do not use the Service.
        </p>
      </>
    ),
  },
  {
    id: 'service',
    title: '2. What Mailey does',
    body: (
      <>
        <p>
          Mailey is a form-to-email service for static websites. You embed a
          public access key in an HTML form or client-side request; Mailey
          validates and filters the submission, formats it into an email, and
          sends it to the recipient email associated with that key.
        </p>
        <p>
          Submissions are also stored in your dashboard inbox so you can read,
          export, and manage them. Optional AI-assisted triage may be enabled
          per access key. Email delivery depends on third-party providers and
          is not guaranteed to reach every inbox.
        </p>
      </>
    ),
  },
  {
    id: 'accounts',
    title: '3. Accounts and security',
    body: (
      <>
        <p>
          You must provide a valid email address and keep your account
          credentials secure. You are responsible for all activity under your
          account and for all access keys you create.
        </p>
        <p>
          Access keys are public by design and are intended to be embedded in
          client-side code. Do not treat an access key as a secret credential,
          and let us know promptly if you believe your account has been
          compromised.
        </p>
      </>
    ),
  },
  {
    id: 'acceptable-use',
    title: '4. Acceptable use',
    body: (
      <>
        <p>You agree not to use Mailey to:</p>
        <ul className={listClass}>
          <li>
            send spam, phishing messages, malware, or unsolicited bulk mail;
          </li>
          <li>
            harass, threaten, or violate the rights of others, or break any
            applicable law;
          </li>
          <li>
            submit content or use access keys on websites you do not own or
            have permission to operate;
          </li>
          <li>
            probe, overload, reverse engineer, or interfere with the Service or
            other users;
          </li>
          <li>
            resell or misrepresent the Service as your own without permission.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'quotas',
    title: '5. Quotas, availability, and changes',
    body: (
      <>
        <p>
          Each access key includes a monthly submission quota as shown in the
          dashboard. We may apply rate limits and fair-use protections to keep
          the Service reliable. Quotas reset according to the period described
          in the dashboard and may change over time.
        </p>
        <p>
          The Service is offered on an &ldquo;as available&rdquo; basis. We may
          modify, suspend, or discontinue features (including free-tier limits)
          at any time, and we will try to give reasonable notice of material
          changes where practical.
        </p>
      </>
    ),
  },
  {
    id: 'third-parties',
    title: '6. Third-party services',
    body: (
      <>
        <p>
          Mailey relies on third-party providers for infrastructure and email
          delivery (for example, Resend for sending email, and optional AI
          classification providers when you enable AI triage). Your use of
          those features is also subject to the relevant provider&apos;s terms
          and policies. We are not responsible for delays, filtering, or
          failures caused by third-party services or recipient mail systems.
        </p>
      </>
    ),
  },
  {
    id: 'ai',
    title: '7. AI-assisted features',
    body: (
      <>
        <p>
          When enabled, AI features may tag submission intent, flag likely spam,
          or draft suggested replies. AI output can be inaccurate or incomplete
          and is provided only as a convenience — review anything you send
          before relying on it. AI triage is fail-open: if the classifier fails
          or times out, the submission is delivered normally.
        </p>
      </>
    ),
  },
  {
    id: 'termination',
    title: '8. Termination',
    body: (
      <>
        <p>
          You can stop using Mailey at any time and delete your account from the
          dashboard. We may suspend or terminate access if you violate these
          Terms, create risk for the Service or others, or where required by
          law. Where reasonable, we will try to notify you first.
        </p>
      </>
    ),
  },
  {
    id: 'disclaimers',
    title: '9. Disclaimers',
    body: (
      <>
        <p>
          The Service is provided &ldquo;as is&rdquo; and &ldquo;as
          available.&rdquo; To the fullest extent permitted by law, Mailey
          disclaims all implied warranties, including merchantability, fitness
          for a particular purpose, and non-infringement. We do not warrant
          that the Service will be uninterrupted, error-free, or that any email
          will be delivered.
        </p>
      </>
    ),
  },
  {
    id: 'liability',
    title: '10. Limitation of liability',
    body: (
      <>
        <p>
          To the fullest extent permitted by law, Mailey and its operators will
          not be liable for any indirect, incidental, special, consequential,
          or punitive damages, or for loss of profits, data, or goodwill,
          arising out of or related to your use of the Service. Our total
          liability for any claim will not exceed the greater of (a) the amount
          you paid us for the Service in the twelve months before the claim, or
          (b) KES 5,000. Some jurisdictions do not allow certain limitations, so
          some of these exclusions may not apply to you.
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: '11. Changes to these terms',
    body: (
      <>
        <p>
          We may update these Terms from time to time. When we do, we will
          update the &ldquo;Last updated&rdquo; date above. If changes are
          material, we will make reasonable efforts to notify you. Continuing
          to use the Service after the updated Terms take effect means you
          accept the revised Terms.
        </p>
      </>
    ),
  },
  {
    id: 'governing-law',
    title: '12. Governing law',
    body: (
      <>
        <p>
          These Terms are governed by the laws of Kenya, without regard to
          conflict-of-law rules. Any dispute will be subject to the competent
          courts of Kenya, unless applicable consumer law gives you another
          forum.
        </p>
      </>
    ),
  },
  {
    id: 'contact',
    title: '13. Contact us',
    body: (
      <>
        <p>
          Questions about these Terms? Email us at{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </>
    ),
  },
]

const privacySections: LegalSection[] = [
  {
    id: 'overview',
    title: '1. Overview',
    body: (
      <>
        <p>
          This Privacy Policy explains how Mailey collects, uses, and protects
          information when you use our dashboard, form submission endpoint, and
          related services. For account information, Mailey acts as the data
          controller. For form submissions sent through your access keys, you
          (the form owner) decide why the data is collected, and Mailey
          processes it to provide the Service to you.
        </p>
      </>
    ),
  },
  {
    id: 'data-we-collect',
    title: '2. Information we collect',
    body: (
      <>
        <ul className={listClass}>
          <li>
            <strong>Account details:</strong> your email address, hashed
            password, email verification status, optional display name,
            timezone, email preferences, and optional referral source.
          </li>
          <li>
            <strong>Form and access key settings:</strong> form labels, public
            access keys, recipient email, allowed domains, quota counters,
            enabled features (AI triage, lead tracking), and form status.
          </li>
          <li>
            <strong>Submissions:</strong> fields submitted through your forms,
            subject, sender email or Reply-To address, source host, timestamps,
            optional AI intent tags and reply drafts, read/spam flags, and any
            tracked lead details you add.
          </li>
          <li>
            <strong>Technical data:</strong> standard request information and
            server logs needed to operate, secure, and troubleshoot the
            Service. Rate-limit counters are kept in memory and expire
            automatically.
          </li>
          <li>
            <strong>Local preferences:</strong> settings saved in your browser
            such as theme choice and dismissed onboarding cards.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'how-we-use',
    title: '3. How we use information',
    body: (
      <>
        <ul className={listClass}>
          <li>provide, maintain, and secure the Service;</li>
          <li>
            deliver verification emails and send form submissions to the
            recipient email on the access key;
          </li>
          <li>
            enforce quotas, rate limits, domain restrictions, and spam
            prevention;
          </li>
          <li>
            store submissions in your inbox and help you organize leads if you
            enable those features;
          </li>
          <li>
            run optional AI triage only for access keys where you have enabled
            it;
          </li>
          <li>
            respond to support requests and send service-related notices.
          </li>
        </ul>
        <p>
          Where data protection law requires a legal basis, we rely on
          performing our contract with you, our legitimate interests in
          operating and securing the Service, your consent where required (for
          example for optional AI features), and legal obligations.
        </p>
      </>
    ),
  },
  {
    id: 'retention',
    title: '4. Storage and retention',
    body: (
      <>
        <p>
          Account data and form/submission records are stored in our database
          for as long as your account is active or as needed to provide the
          Service. You can delete individual submissions, leads, and forms, and
          you can delete your entire account from the dashboard, which removes
          associated account data. Some residual copies may remain in backups
          or logs for a limited period, and we may retain information where
          required by law.
        </p>
      </>
    ),
  },
  {
    id: 'sharing',
    title: '5. Sharing and service providers',
    body: (
      <>
        <p>We do not sell your personal information. We share data only as needed to run Mailey:</p>
        <ul className={listClass}>
          <li>
            <strong>Email delivery providers</strong> (such as Resend) to send
            verification messages and form notifications;
          </li>
          <li>
            <strong>Optional AI providers</strong> (such as Google Gemini) when
            AI triage is enabled on a form key — submission fields are sent for
            classification and draft generation;
          </li>
          <li>
            <strong>Hosting, database, and infrastructure providers</strong>{' '}
            that store and serve the Service;
          </li>
          <li>
            authorities or other parties where required by law or necessary to
            protect rights, safety, and security.
          </li>
        </ul>
        <p>
          Service providers are only given the information needed to perform
          their tasks and are expected to protect it appropriately.
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: '6. Cookies and local storage',
    body: (
      <>
        <p>
          Mailey uses a strictly necessary session cookie (HTTP-only,
          SameSite=Lax) to keep you signed in. We also use browser local storage
          for preferences such as your color theme, dismissed welcome card, and
          starred forms. We do not use advertising trackers or third-party
          analytics cookies in the dashboard.
        </p>
      </>
    ),
  },
  {
    id: 'security',
    title: '7. Security',
    body: (
      <>
        <p>
          We use safeguards such as bcrypt password hashing, signed session
          tokens, rate limiting, optional domain restrictions, and transport
          encryption in production. No method of transmission or storage is
          completely secure, so we cannot guarantee absolute security. Keep
          your password safe and notify us promptly of any suspected
          unauthorized access.
        </p>
      </>
    ),
  },
  {
    id: 'rights',
    title: '8. Your rights and choices',
    body: (
      <>
        <p>
          Depending on where you live, you may have rights to access, correct,
          delete, restrict, or object to processing of your personal data, and
          to data portability. You can:
        </p>
        <ul className={listClass}>
          <li>
            update your profile and email preferences in the Account section;
          </li>
          <li>
            export your account, forms, submissions, and leads from the
            dashboard;
          </li>
          <li>delete submissions, leads, forms, or your whole account; or</li>
          <li>
            contact us to request access, correction, or deletion. You may also
            lodge a complaint with your local data protection authority.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'international',
    title: '9. International processing',
    body: (
      <>
        <p>
          Our providers may process data in countries other than the one where
          you live. Where required, we rely on appropriate safeguards for
          international transfers. Regardless of location, we apply this
          Privacy Policy to your information.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: '10. Children',
    body: (
      <>
        <p>
          Mailey is not directed to children and is not intended for use by
          anyone under the age required to consent to online services in their
          jurisdiction. We do not knowingly collect personal information from
          children. If you believe a child has provided us information, contact
          us and we will delete it.
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: '11. Changes to this policy',
    body: (
      <>
        <p>
          We may update this Privacy Policy from time to time. The updated
          version will be posted here with a new &ldquo;Last updated&rdquo;
          date. If changes are significant, we will make reasonable efforts to
          notify you before they apply.
        </p>
      </>
    ),
  },
  {
    id: 'contact',
    title: '12. Contact',
    body: (
      <>
        <p>
          For privacy questions or requests, email us at{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </>
    ),
  },
]

const legalCopy: Record<
  LegalKind,
  {
    title: string
    description: string
    intro: string
    sections: LegalSection[]
    footerLabel: string
  }
> = {
  terms: {
    title: 'Terms of Service',
    description:
      'The rules for using Mailey, our form-to-email service and dashboard.',
    intro:
      'Clear, plain-language terms covering how Mailey works, what we expect from each other, and how we handle changes and disputes.',
    sections: termsSections,
    footerLabel: 'terms',
  },
  privacy: {
    title: 'Privacy Policy',
    description:
      'How Mailey collects, uses, stores, and protects your information.',
    intro:
      'What we collect to run Mailey, how form submissions and optional AI features are handled, and the controls you have over your data.',
    sections: privacySections,
    footerLabel: 'privacy practices',
  },
}

export function LegalPage({ kind }: { kind: LegalKind }) {
  const copy = legalCopy[kind]
  const isTerms = kind === 'terms'

  useEffect(() => {
    const description =
      kind === 'terms'
        ? 'Read the Mailey Terms of Service covering acceptable use, accounts, forms, submissions, data, and liability.'
        : 'Read how Mailey collects, uses, stores, and protects your account data, form submissions, and leads.'
    setSeo({
      title: `${copy.title} — Mailey`,
      description,
      path: `/${kind}`,
      robots:
        'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      ogType: 'article',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: copy.title,
        description,
        url: `https://app.mailey-mail.co.ke/${kind}`,
        inLanguage: 'en',
        publisher: {
          '@type': 'Organization',
          name: 'Mailey',
          url: 'https://mailey-mail.co.ke/',
        },
      },
    })
  }, [copy.title, kind])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a
            href="/"
            className="flex items-center gap-2.5 rounded-lg text-slate-900"
          >
            <MaileyLogo className="h-8 w-8 shrink-0" />
            <span className="text-sm font-bold tracking-tight">Mailey</span>
          </a>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Back to app
            </a>
            <ThemeToggle variant="floating" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <nav aria-label="On this page" className="sticky top-24 space-y-1">
              <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                On this page
              </p>
              {copy.sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  {section.title}
                </a>
              ))}
            </nav>
          </aside>

          <article className="min-w-0 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-10">
            <div className="border-b border-slate-100 pb-8">
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
                Legal · {isTerms ? 'Terms' : 'Privacy'}
              </span>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                {copy.title}
              </h1>
              <p className="mt-2 text-xs text-slate-400">
                Last updated: {LAST_UPDATED}
              </p>
              <p className="mt-5 max-w-2xl text-sm leading-relaxed text-slate-600">
                {copy.intro}
              </p>
            </div>

            <div className="mt-9 space-y-9">
              {copy.sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  aria-labelledby={`${section.id}-heading`}
                  className="scroll-mt-24"
                >
                  <h2
                    id={`${section.id}-heading`}
                    className="text-lg font-bold tracking-tight text-slate-900"
                  >
                    {section.title}
                  </h2>
                  <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
                    {section.body}
                  </div>
                </section>
              ))}
            </div>

            <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm leading-relaxed text-slate-600">
              Questions about these {copy.footerLabel}? Email{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
                {CONTACT_EMAIL}
              </a>
              .
            </div>
          </article>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© 2026 Mailey. Forms, minus the backend.</p>
          <div className="flex items-center gap-4">
            <a
              href="/terms"
              aria-current={isTerms ? 'page' : undefined}
              className="font-medium text-slate-600 hover:text-slate-900"
            >
              Terms
            </a>
            <a
              href="/privacy"
              aria-current={!isTerms ? 'page' : undefined}
              className="font-medium text-slate-600 hover:text-slate-900"
            >
              Privacy
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-medium text-slate-600 hover:text-slate-900"
            >
              Contact
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default LegalPage
