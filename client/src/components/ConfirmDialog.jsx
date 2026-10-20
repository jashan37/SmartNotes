import { useEffect, useRef } from 'react';

// macOS-style alert built on the native <dialog> element (focus trapping and Escape come for free).
// Cancel gets focus, so pressing Enter by accident never deletes anything.
export default function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onCancel }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="alert"
      aria-labelledby="alert-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="alert-title" className="alert-title">{title}</h2>
      <p className="alert-message">{message}</p>
      <div className="alert-actions">
        <button type="button" className="alert-btn" onClick={onCancel} autoFocus>
          Cancel
        </button>
        <button type="button" className="alert-btn destructive" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
