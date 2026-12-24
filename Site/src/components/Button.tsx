import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react'
import { ArrowIcon } from './icons'

interface ButtonLinkProps {
  href: string
  children: ReactNode
  arrow?: boolean
  fullWidth?: boolean
  className?: string
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}

export function ButtonLink({
  href,
  children,
  arrow = false,
  fullWidth = false,
  className = '',
  onClick,
}: ButtonLinkProps) {
  return (
    <a
      href={href}
      onClick={onClick}
      className={['btn', fullWidth ? 'btn-full' : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
      {arrow && <ArrowIcon />}
    </a>
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode
}

export function Button({ children, className = '', ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={['btn', className].filter(Boolean).join(' ')}
    >
      {children}
    </button>
  )
}
