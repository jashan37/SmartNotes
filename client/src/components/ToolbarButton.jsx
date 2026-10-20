import { shortcutLabel } from '../utils/platform.js';

// Icon button for the toolbar and menus. mousedown is cancelled so clicking a button
// never takes focus (and the text selection) away from the editor.
export default function ToolbarButton({ label, keys, active, className = 'tb-btn', children, ...props }) {
  const hint = keys ? `${label} (${shortcutLabel(keys)})` : label;

  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      title={hint}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      {...props}
    >
      {children}
    </button>
  );
}
