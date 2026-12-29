import { useEffect } from 'react'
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

import { FeaturesPage } from './sections/FeaturesPage'
import { PricingPage } from './sections/PricingPage'
import { ContactPage } from './sections/ContactPage'
import { BlogPage } from './sections/BlogPage'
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
          <FeaturesPage />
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
          <PricingPage />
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
          <ContactPage />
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
          <BlogPage />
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
