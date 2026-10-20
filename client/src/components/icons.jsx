// Custom icons where the icon set has no close match.

// Checklist: round checkboxes with lines, as in Apple Notes.
export function ChecklistIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="5.5" cy="7" r="2.75" />
      <path d="m4.4 7 .8.8 1.5-1.6" />
      <circle cx="5.5" cy="17" r="2.75" />
      <path d="M11 7h10M11 17h10" />
    </svg>
  );
}
