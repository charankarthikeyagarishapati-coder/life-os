interface LifeOSLogoProps {
  size?: number
  showWordmark?: boolean
}

/** Custom layered geometric orbital-prism SVG mark in Indigo -> Cyan gradient. */
export function LifeOSLogo({ size = 28, showWordmark = true }: LifeOSLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="lifeos-prism-grad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="52%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
          <linearGradient id="lifeos-orbit-grad" x1="2" y1="26" x2="34" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#818CF8" stopOpacity="0.4" />
          </linearGradient>
        </defs>
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="10"
          fill="url(#lifeos-prism-grad)"
          fillOpacity="0.16"
          stroke="url(#lifeos-prism-grad)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        {/* Layered diamond prism */}
        <path
          d="M18 6.5L27.5 18L18 29.5L8.5 18L18 6.5Z"
          fill="url(#lifeos-prism-grad)"
          fillOpacity="0.9"
        />
        <path
          d="M18 6.5L27.5 18L18 19.5V6.5Z"
          fill="#FFFFFF"
          fillOpacity="0.28"
        />
        {/* Orbital ring */}
        <ellipse
          cx="18"
          cy="18"
          rx="13.5"
          ry="5.2"
          transform="rotate(-24 18 18)"
          stroke="url(#lifeos-orbit-grad)"
          strokeWidth="1.4"
        />
        <circle cx="28.6" cy="13.2" r="1.9" fill="#22D3EE" />
      </svg>

      {showWordmark && (
        <span
          className="font-display text-[15px] font-bold tracking-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          Life<span className="brand-gradient-text">OS</span>
        </span>
      )}
    </span>
  )
}
