import { useRef } from 'react'
import { APP_URL, DOCS_URL } from '../lib/config'
import { ButtonLink } from './Button'
import { MenuIcon } from './icons'
import { Logo } from './Logo'

const PATH = window.location.pathname.replace(/\/+$/, '')
const IS_FEATURES_PAGE = PATH.endsWith('/features')
const IS_CONTACT_PAGE = PATH.endsWith('/contact')
const IS_BLOG_PAGE = PATH.endsWith('/blog')
const IS_SUBPAGE = IS_FEATURES_PAGE || IS_CONTACT_PAGE || IS_BLOG_PAGE

const NAV_LINKS = [
  { label: 'Features', href: '/features', path: '/features' },
  { label: 'Contact Us', href: '/contact', path: '/contact' },
  { label: 'Pricing', href: '/#pricing' },
  { label: 'Blog', href: '/blog', path: '/blog' },
  { label: 'Documentation', href: DOCS_URL },
]

export function SiteHeader() {
  const menuRef = useRef<HTMLUListElement>(null)

  const closeMobileMenu = () => {
    const menu = menuRef.current
    if (menu?.matches(':popover-open')) menu.hidePopover()
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <a
          className="brand"
          href={IS_SUBPAGE ? '/' : '#top'}
          onClick={closeMobileMenu}
        >
          <Logo />
          <span className="brand-word">
            Mai<span>ley</span>
          </span>
        </a>

        <nav className="site-nav" aria-label="Primary">
          <button
            type="button"
            className="menu-button"
            {...({
              popovertarget: 'site-menu',
              popovertargetaction: 'toggle',
            } as Record<string, string>)}
            aria-controls="site-menu"
          >
            <MenuIcon />
            <span className="visually-hidden">Menu</span>
          </button>

          <ul
            id="site-menu"
            ref={menuRef}
            className="site-menu"
            {...({ popover: 'auto' } as Record<string, string>)}
          >
            {NAV_LINKS.map((link) => {
              const isActive = link.path ? PATH.endsWith(link.path) : false
              return (
                <li key={link.label}>
                  <a
                    href={link.href}
                    onClick={closeMobileMenu}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {link.label}
                  </a>
                </li>
              )
            })}
            <li>
              <ButtonLink href={APP_URL} onClick={closeMobileMenu}>
                Login / Sign up
              </ButtonLink>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}
