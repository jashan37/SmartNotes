export const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const MAC_SYMBOLS = { Shift: '⇧', Mod: '⌘', Alt: '⌥' };

// Turns 'Shift+Mod+T' into '⇧⌘T' on a Mac and 'Ctrl+Shift+T' elsewhere.
export function shortcutLabel(keys) {
  if (!keys) return '';
  const parts = keys.split('+');

  if (isMac) {
    const order = ['Alt', 'Shift', 'Mod']; // the order macOS menus use
    const modifiers = parts.filter((p) => order.includes(p)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const key = parts.filter((p) => !order.includes(p)).join('');
    return modifiers.map((m) => MAC_SYMBOLS[m]).join('') + key;
  }

  const order = ['Mod', 'Alt', 'Shift'];
  const names = { Mod: 'Ctrl', Alt: 'Alt', Shift: 'Shift' };
  const modifiers = parts.filter((p) => order.includes(p)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const key = parts.filter((p) => !order.includes(p)).join('');
  return [...modifiers.map((m) => names[m]), key].join('+');
}

export function formatNoteDate(isoDate) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(isoDate));
}
