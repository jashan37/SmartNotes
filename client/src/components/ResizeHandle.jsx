import { useRef } from 'react';

const STEP = 16; // pixels per arrow-key press

/**
 * A draggable divider between two panels. Drag it (mouse, pen or touch), or focus it and use the
 * arrow keys; double-click puts the panel back to its default width.
 * `side="right"` is for a panel on the right of the handle, which grows when dragged to the left.
 */
export default function ResizeHandle({ label, value, min, max, onChange, onReset, side = 'left' }) {
  const drag = useRef(null);
  const direction = side === 'right' ? -1 : 1;
  const clamp = (width) => Math.min(max, Math.max(min, width));

  const onPointerDown = (event) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startValue: value };
    document.body.classList.add('is-resizing');
  };

  const onPointerMove = (event) => {
    if (!drag.current) return;
    onChange(clamp(drag.current.startValue + direction * (event.clientX - drag.current.startX)));
  };

  const endDrag = () => {
    drag.current = null;
    document.body.classList.remove('is-resizing');
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowLeft') onChange(clamp(value - direction * STEP));
    else if (event.key === 'ArrowRight') onChange(clamp(value + direction * STEP));
    else return;
    event.preventDefault();
  };

  return (
    <div
      className="resize-handle"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={`${label} (drag to resize, double-click to reset)`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}
