import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.tsx'
import { LegalPage } from './components/LegalPage'

const pathname = window.location.pathname.replace(/\/+$/, '') || '/'

const root =
  pathname === '/terms' ? (
    <LegalPage kind="terms" />
  ) : pathname === '/privacy' ? (
    <LegalPage kind="privacy" />
  ) : (
    <App />
  )

createRoot(document.getElementById('root')!).render(
  <StrictMode>{root}</StrictMode>,
)
