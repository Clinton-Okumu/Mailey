import { DocsView } from './DocsView'
import { MaileyLogo } from './MaileyLogo'
import { SITE_URL } from '../lib/site'

export function PublicDocsPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a
            href="/"
            className="flex items-center gap-2.5 text-slate-900 no-underline"
          >
            <MaileyLogo className="h-8 w-8" />
            <span className="text-base font-bold tracking-tight">Mailey</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              Docs
            </span>
          </a>

          <div className="flex items-center gap-2">
            <a
              href={SITE_URL}
              className="hidden rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 sm:inline-block"
            >
              Back to site
            </a>
            <a
              href="/"
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              Login / Sign up
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <DocsView
          keys={[]}
          openFormsLabel="Open Mailey"
          onOpenForms={() => {
            window.location.href = '/'
          }}
        />
      </main>
    </div>
  )
}
