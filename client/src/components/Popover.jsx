import { useEffect, useRef } from 'react';

// A panel that opens under its trigger and closes on outside click or Escape.
export default function Popover({ open, onClose, anchorRef, label, className = '', children }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event) => {
      const inside = panelRef.current?.contains(event.target) || anchorRef.current?.contains(event.target);
      if (!inside) onClose();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose({ restoreFocus: true });
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, anchorRef]);

  if (!open) return null;

  return (
    <div ref={panelRef} className={`popover ${className}`} role="dialog" aria-label={label}>
      {children}
    </div>
  );
}
