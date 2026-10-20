import { FontFamily } from '@tiptap/extension-text-style';
import { FONTS } from '../formatting.js';

const presets = Object.fromEntries(FONTS.filter((font) => font.family).map((font) => [font.id, font.family]));

// Maps simple names ("serif", "monospace"…), which the AI writes, onto our font presets
// so the text looks the same as when a user picks the font from the menu.
function normalizeFont(value) {
  if (!value) return null;
  const known = FONTS.find((font) => font.family === value);
  if (known) return known.family;

  const name = value.toLowerCase().replace(/["']/g, '').split(',')[0].trim();
  if (['serif', 'ui-serif', 'new york', 'georgia'].includes(name)) return presets.serif;
  if (['rounded', 'ui-rounded', 'sf pro rounded', 'nunito', 'nunito variable'].includes(name)) return presets.rounded;
  if (['monospace', 'mono', 'ui-monospace', 'sf mono', 'menlo', 'consolas'].includes(name)) return presets.mono;
  if (['sans-serif', 'system-ui', 'default'].includes(name)) return null;
  return value;
}

export const NoteFontFamily = FontFamily.extend({
  addGlobalAttributes() {
    return (this.parent?.() ?? []).map((group) => ({
      ...group,
      attributes: {
        ...group.attributes,
        fontFamily: {
          ...group.attributes.fontFamily,
          parseHTML: (element) => normalizeFont(element.style.fontFamily),
        },
      },
    }));
  },
});
