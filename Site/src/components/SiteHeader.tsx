import { useEffect, useRef } from 'react'
import { APP_URL, DOCS_URL } from '../lib/config'
import { useSiteLocation } from '../lib/router'
import { ButtonLink } from './Button'
import { MenuIcon } from './icons'
import { Logo } from './Logo'

const NAV_LINKS = [
  { label: 'Features', href: '/features', path: '/features' },
  { label: 'Contact Us', href: '/contact', path: '/contact' },
  { label: 'Pricing', href: '/pricing', path: '/pricing' },
  { label: 'Documentation', href: DOCS_URL },
]

export function SiteHeader() {
  const menuRef = useRef<HTMLUListElement>(null)
  const { path } = useSiteLocation()
  const isHome = path === '/'

  const closeMobileMenu = () => {
    const menu = menuRef.current
    if (menu?.matches(':popover-open')) menu.hidePopover()
  }

  useEffect(() => {
    closeMobileMenu()
  }, [path])

  return (
    <header className="site-header">
      <div className="header-inner">
        <a
          className="brand"
          href={isHome ? '#top' : '/'}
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
              const isActive = link.path ? path === link.path : false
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
