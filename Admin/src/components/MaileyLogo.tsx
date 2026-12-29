import { useId } from 'react'

interface MaileyLogoProps {
  className?: string
}

export function MaileyLogo({ className = 'h-9 w-9' }: MaileyLogoProps) {
  const id = useId()
  const bgId = `mailey-bg-${id}`
  const accentId = `mailey-accent-${id}`

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>
        <linearGradient
          id={accentId}
          x1="22"
          y1="12"
          x2="42"
          y2="34"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
      </defs>

      <rect width="64" height="64" rx="16" fill={`url(#${bgId})`} />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="15"
        stroke="#FFFFFF"
        strokeOpacity="0.1"
        strokeWidth="2"
      />
      <path
        d="M32 14V31M32 31L24.5 23.5M32 31L39.5 23.5"
        stroke={`url(#${accentId})`}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15 35.5C15 34.1193 16.1193 33 17.5 33H24.2C25.1 33 25.92 33.48 26.36 34.26L27.64 36.54C28.08 37.32 28.9 37.8 29.8 37.8H34.2C35.1 37.8 35.92 37.32 36.36 36.54L37.64 34.26C38.08 33.48 38.9 33 39.8 33H46.5C47.8807 33 49 34.1193 49 35.5V44.5C49 47.5376 46.5376 50 43.5 50H20.5C17.4624 50 15 47.5376 15 44.5V35.5Z"
        fill="#FFFFFF"
      />
    </svg>
  )
}
