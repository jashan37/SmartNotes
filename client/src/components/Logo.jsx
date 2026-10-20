// The SmartNotes mark: two lines of a note with an AI spark, on Notes yellow.
export default function Logo({ size = 28, className = '' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="smartnotes-logo-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD84D" />
          <stop offset="1" stopColor="#F5B400" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14.5" fill="url(#smartnotes-logo-bg)" />
      <path d="M14.5 23h25M14.5 36h14" stroke="#1d1d1f" strokeWidth="5" strokeLinecap="round" />
      <path
        d="M43.5 27c.9 5 3.5 7.6 8.5 8.5-5 .9-7.6 3.5-8.5 8.5-.9-5-3.5-7.6-8.5-8.5 5-.9 7.6-3.5 8.5-8.5z"
        fill="#1d1d1f"
      />
    </svg>
  );
}
