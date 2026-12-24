export function Logo() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="logo"
    >
      <defs>
        <linearGradient
          id="ml3-face"
          x1="10"
          y1="4"
          x2="54"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#475569" />
          <stop offset="0.42" stopColor="#1E293B" />
          <stop offset="1" stopColor="#0B1220" />
        </linearGradient>
        <linearGradient
          id="ml3-arrow"
          x1="24"
          y1="12"
          x2="41"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#7DD3FC" />
          <stop offset="1" stopColor="#818CF8" />
        </linearGradient>
        <linearGradient
          id="ml3-tray"
          x1="22"
          y1="34"
          x2="42"
          y2="52"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#CBD5E1" />
        </linearGradient>
        <filter id="ml3-shadow" x="-20%" y="-20%" width="140%" height="145%">
          <feDropShadow
            dx="0"
            dy="2.5"
            stdDeviation="2.2"
            floodColor="#020617"
            floodOpacity="0.55"
          />
        </filter>
      </defs>

      <g filter="url(#ml3-shadow)">
        <rect x="5" y="7" width="54" height="54" rx="14" fill="#020617" />
        <rect x="4" y="5.5" width="56" height="54" rx="14" fill="#0F172A" />
        <rect
          x="4"
          y="2"
          width="56"
          height="54"
          rx="14"
          fill="url(#ml3-face)"
          stroke="#64748B"
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />
        <path
          d="M19 4.5h26c5.6 0 10 3.3 11.8 8"
          stroke="#CBD5E1"
          strokeOpacity="0.5"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>

      <ellipse cx="32" cy="29" rx="19" ry="16" fill="#38BDF8" opacity="0.12" />

      <path
        d="M32 16.5V33.5M32 33.5L23.5 25M32 33.5L40.5 25"
        stroke="#060B16"
        strokeOpacity="0.75"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M32 14V31M32 31L24 23M32 31L40 23"
        stroke="url(#ml3-arrow)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M15 35.5C15 34.1193 16.1193 33 17.5 33H24.2C25.1 33 25.92 33.48 26.36 34.26L27.64 36.54C28.08 37.32 28.9 37.8 29.8 37.8H34.2C35.1 37.8 35.92 37.32 36.36 36.54L37.64 34.26C38.08 33.48 38.9 33 39.8 33H46.5C47.8807 33 49 34.1193 49 35.5V44.5C49 47.5376 46.5376 50 43.5 50H20.5C17.4624 50 15 47.5376 15 44.5V35.5Z"
        transform="translate(0 3.2)"
        fill="#64748B"
      />
      <path
        d="M15 35.5C15 34.1193 16.1193 33 17.5 33H24.2C25.1 33 25.92 33.48 26.36 34.26L27.64 36.54C28.08 37.32 28.9 37.8 29.8 37.8H34.2C35.1 37.8 35.92 37.32 36.36 36.54L37.64 34.26C38.08 33.48 38.9 33 39.8 33H46.5C47.8807 33 49 34.1193 49 35.5V44.5C49 47.5376 46.5376 50 43.5 50H20.5C17.4624 50 15 47.5376 15 44.5V35.5Z"
        fill="url(#ml3-tray)"
      />
      <path
        d="M17.5 34.1H23.7c.6 0 1.1.3 1.4.8l1.3 2.3c.5.8 1.3 1.3 2.2 1.3h4.8c.9 0 1.7-.5 2.2-1.3l1.3-2.3c.3-.5.8-.8 1.4-.8h6.2"
        stroke="#FFFFFF"
        strokeOpacity="0.75"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </svg>
  )
}
