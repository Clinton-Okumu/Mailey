import { lazy, Suspense, useEffect } from 'react'
import { applyRouteSeo } from './lib/seo'
import './App.css'
import { SiteHeader } from './components/SiteHeader'
import { SiteFooter } from './components/SiteFooter'
import { Hero } from './sections/Hero'
import { TechFeatures } from './sections/TechFeatures'
import { HowItWorks } from './sections/HowItWorks'
import { Testimonial } from './sections/Testimonial'
import { Faq } from './sections/Faq'
import { Hosts } from './sections/Hosts'
import { FinalCta } from './sections/FinalCta'

// Secondary pages load on demand so the home page doesn't pay for them.
const FeaturesPage = lazy(() =>
  import('./sections/FeaturesPage').then((m) => ({ default: m.FeaturesPage })),
)
const PricingPage = lazy(() =>
  import('./sections/PricingPage').then((m) => ({ default: m.PricingPage })),
)
const ContactPage = lazy(() =>
  import('./sections/ContactPage').then((m) => ({ default: m.ContactPage })),
)
const BlogPage = lazy(() =>
  import('./sections/BlogPage').then((m) => ({ default: m.BlogPage })),
)
import {
  applyLocationScroll,
  handleInternalLinkClick,
  listenForHistoryChanges,
  useSiteLocation,
} from './lib/router'

function App() {
  const { path, search, hash } = useSiteLocation()

  useEffect(() => {
    const previousRestoration = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    document.addEventListener('click', handleInternalLinkClick)
    const stopListening = listenForHistoryChanges()

    return () => {
      document.removeEventListener('click', handleInternalLinkClick)
      stopListening()
      window.history.scrollRestoration = previousRestoration
    }
  }, [])

  useEffect(() => {
    applyLocationScroll()
    applyRouteSeo(path)
  }, [path, search, hash])

  if (path === '/features') {
    return (
      <div className="page" id="top">
        <SiteHeader />
        <main>
          <Suspense fallback={null}>
            <FeaturesPage />
          </Suspense>
        </main>
        <SiteFooter />
      </div>
    )
  }

  if (path === '/pricing') {
    return (
      <div className="page" id="top">
        <SiteHeader />
        <main>
          <Suspense fallback={null}>
            <PricingPage />
          </Suspense>
        </main>
        <SiteFooter />
      </div>
    )
  }

  if (path === '/contact') {
    return (
      <div className="page" id="top">
        <SiteHeader />
        <main>
          <Suspense fallback={null}>
            <ContactPage />
          </Suspense>
        </main>
        <SiteFooter />
      </div>
    )
  }

  if (path === '/blog') {
    return (
      <div className="page" id="top">
        <SiteHeader />
        <main>
          <Suspense fallback={null}>
            <BlogPage />
          </Suspense>
        </main>
        <SiteFooter />
      </div>
    )
  }

  return (
    <div className="page" id="top">
      <SiteHeader />
      <main>
        <Hero />
        <TechFeatures />
        <HowItWorks />
        <Testimonial />
        <Faq />
        <Hosts />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  )
}

export default App
