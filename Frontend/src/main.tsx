import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.tsx'

// oxlint-disable-next-line react/only-export-components -- entry file, no exports by design
const LegalPage = lazy(() => import('./components/LegalPage'))

const pathname = window.location.pathname.replace(/\/+$/, '') || '/'

const legalFallback = (
  <div className="boot-screen" role="status" aria-busy="true">
    <span className="boot-spinner" aria-hidden="true" />
    <span>Loading Mailey…</span>
  </div>
)

const root =
  pathname === '/terms' ? (
    <Suspense fallback={legalFallback}>
      <LegalPage kind="terms" />
    </Suspense>
  ) : pathname === '/privacy' ? (
    <Suspense fallback={legalFallback}>
      <LegalPage kind="privacy" />
    </Suspense>
  ) : (
    <App />
  )

createRoot(document.getElementById('root')!).render(
  <StrictMode>{root}</StrictMode>,
)
