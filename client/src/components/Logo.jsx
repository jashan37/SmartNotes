// The SmartNotes mark: a note page with an AI sparkle, on Notes yellow.
export default function Logo({ size = 28, className = '' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="smartnotes-logo-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD54A" />
          <stop offset="1" stopColor="#F2A900" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#smartnotes-logo-bg)" />
      <rect x="13" y="11" width="36" height="42" rx="7" fill="#fff" />
      <path d="M20 23h20M20 31h22M20 39h12" stroke="#EDB21C" strokeWidth="3.4" strokeLinecap="round" />
      <path
        d="M47 35c.9 5 3.9 8 9 9-5.1 1-8.1 4-9 9-.9-5-3.9-8-9-9 5.1-1 8.1-4 9-9z"
        fill="#1d1d1f"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
