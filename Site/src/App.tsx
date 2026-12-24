import { useEffect } from 'react'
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
import { ContactPage } from './sections/ContactPage'
import { BlogPage } from './sections/BlogPage'

const PATH = window.location.pathname.replace(/\/+$/, '')
const IS_FEATURES_PAGE = PATH.endsWith('/features')
const IS_CONTACT_PAGE = PATH.endsWith('/contact')
const IS_BLOG_PAGE = PATH.endsWith('/blog')

function App() {
  useEffect(() => {
    const isSubpage = IS_FEATURES_PAGE || IS_CONTACT_PAGE || IS_BLOG_PAGE
    if (isSubpage || !window.location.hash) return
    const id = decodeURIComponent(window.location.hash.slice(1))
    document.getElementById(id)?.scrollIntoView()
  }, [])

  if (IS_FEATURES_PAGE) {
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

  if (IS_CONTACT_PAGE) {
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

  if (IS_BLOG_PAGE) {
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
