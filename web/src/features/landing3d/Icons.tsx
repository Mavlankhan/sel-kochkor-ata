/** Small line icons of the data sources (decorative; each step also has its name in text). */
export function SourceIcon({ kind }: { kind: string }) {
  const common = { width: 28, height: 28, viewBox: '0 0 28 28', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  switch (kind) {
    case 'terrain':
      return (
        <svg {...common}>
          <path d="M2 22 L9 10 L13 16 L18 7 L26 22 Z" />
          <path d="M5 18 C9 17 12 19 16 18 S 22 16 24 18" opacity="0.6" />
        </svg>
      )
    case 'rain':
      return (
        <svg {...common}>
          <path d="M7 14 a5 5 0 0 1 1-9.8 A7 7 0 0 1 21 7 a4 4 0 0 1 0 7 Z" />
          <path d="M9 18 l-1.5 4 M14 18 l-1.5 4 M19 18 l-1.5 4" />
        </svg>
      )
    case 'optical':
      return (
        <svg {...common}>
          <rect x="9" y="9" width="10" height="10" rx="1.5" />
          <path d="M2 11 h5 v6 h-5 Z M21 11 h5 v6 h-5 Z M14 19 v4 M11 25 h6" />
        </svg>
      )
    case 'radar':
      return (
        <svg {...common}>
          <path d="M5 23 A12 12 0 0 1 17 5" />
          <path d="M9 23 A8 8 0 0 1 17 9" />
          <path d="M13 23 A4 4 0 0 1 17 13" />
          <circle cx="17" cy="23" r="1.6" fill="currentColor" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <rect x="3" y="4" width="8" height="8" rx="1" opacity="0.55" />
          <rect x="17" y="4" width="8" height="8" rx="1" opacity="0.55" />
          <rect x="3" y="16" width="8" height="8" rx="1" opacity="0.55" />
          <path d="M16 20 l3 3 l6-7" />
        </svg>
      )
  }
}
