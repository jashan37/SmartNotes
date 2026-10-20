import { CircleAlert, LoaderCircle } from 'lucide-react';

// Full-page loading and error states.
export default function StatusScreen({ loading, title, message, actionLabel, onAction }) {
  if (loading) {
    return (
      <div className="status-screen" role="status">
        <LoaderCircle className="spin" aria-hidden="true" />
        <span className="visually-hidden">Loading note</span>
      </div>
    );
  }

  return (
    <div className="status-screen" role="alert">
      <CircleAlert className="status-icon" aria-hidden="true" />
      <h1>{title}</h1>
      <p>{message}</p>
      {onAction && (
        <button type="button" className="text-btn primary" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
