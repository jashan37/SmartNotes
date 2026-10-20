// Everything the toolbar and keyboard shortcuts can do to the text, in one place.

import { HIGHLIGHT_COLORS } from './extensions/NoteHighlight.js';
import { TEXT_COLORS } from './extensions/NoteTextColor.js';

export { HIGHLIGHT_COLORS, TEXT_COLORS };

// Block styles from Apple Notes' "Aa" menu. Only one can be active at a time.
export const TEXT_STYLES = [
  { id: 'title', label: 'Title', keys: 'Shift+Mod+T' },
  { id: 'heading', label: 'Heading', keys: 'Shift+Mod+H' },
  { id: 'subheading', label: 'Subheading', keys: 'Shift+Mod+J' },
  { id: 'body', label: 'Body', keys: 'Shift+Mod+B' },
  { id: 'mono', label: 'Monostyled', keys: 'Shift+Mod+M' },
];

export const LIST_STYLES = [
  { id: 'bullet', label: 'Bulleted List', marker: '•', keys: 'Shift+Mod+7' },
  { id: 'dashed', label: 'Dashed List', marker: '–', keys: 'Shift+Mod+8' },
  { id: 'numbered', label: 'Numbered List', marker: '1.', keys: 'Shift+Mod+9' },
  { id: 'quote', label: 'Block Quote', marker: '|', keys: "Mod+'" },
];

export const ALIGNMENTS = ['left', 'center', 'right', 'justify'];

// Safari shows Apple's own fonts (SF Pro, New York, SF Pro Rounded, SF Mono) through the ui-* names.
// Other browsers don't support those names, so each family has a fallback that looks close:
// Georgia, the bundled Nunito (rounded) and Menlo/Consolas.
export const FONTS = [
  { id: 'default', label: 'Default', family: null },
  { id: 'serif', label: 'Serif', family: 'ui-serif, "New York", Georgia, serif' },
  { id: 'rounded', label: 'Rounded', family: 'ui-rounded, "SF Pro Rounded", "Nunito Variable", sans-serif' },
  { id: 'mono', label: 'Mono', family: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
];

const WRAPPER_STYLES = {
  bulletList: 'bullet',
  dashedList: 'dashed',
  orderedList: 'numbered',
  taskList: 'checklist',
  blockquote: 'quote',
};

const HEADING_STYLES = { 1: 'title', 2: 'heading', 3: 'subheading' };

// Which style the cursor is in. The innermost list or quote wins over the line's own style.
export function currentStyle(editor) {
  const { $from } = editor.state.selection;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const style = WRAPPER_STYLES[$from.node(depth).type.name];
    if (style) return style;
  }

  const block = $from.parent;
  if (block.type.name === 'heading') return HEADING_STYLES[block.attrs.level] ?? 'body';
  if (block.type.name === 'codeBlock') return 'mono';
  return 'body';
}

/**
 * Applies a block style.
 * Text styles (Title, Body…) stay put if picked again; lists and quotes toggle off, like Apple Notes.
 * clearNodes() lifts text out of lists/quotes and turns it back into plain paragraphs first.
 */
export function applyStyle(editor, styleId) {
  const active = currentStyle(editor) === styleId;
  const chain = editor.chain().focus();

  switch (styleId) {
    case 'title':
      return active ? chain.run() : chain.clearNodes().setHeading({ level: 1 }).run();
    case 'heading':
      return active ? chain.run() : chain.clearNodes().setHeading({ level: 2 }).run();
    case 'subheading':
      return active ? chain.run() : chain.clearNodes().setHeading({ level: 3 }).run();
    case 'body':
      return chain.clearNodes().run();
    case 'mono':
      return active ? chain.run() : chain.clearNodes().setCodeBlock().run();
    case 'bullet':
      return chain.toggleBulletList().run();
    case 'dashed':
      return chain.toggleDashedList().run();
    case 'numbered':
      return chain.toggleOrderedList().run();
    case 'checklist':
      return chain.toggleTaskList().run();
    case 'quote':
      return active ? chain.lift('blockquote').run() : chain.clearNodes().setBlockquote().run();
    default:
      return false;
  }
}

// Apple Notes "Mark as Checked": ticks or unticks the checklist item at the cursor.
export function toggleTaskChecked(editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === 'taskItem') {
      const pos = $from.before(depth);
      return editor
        .chain()
        .focus()
        .command(({ tr }) => {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: !node.attrs.checked });
          return true;
        })
        .run();
    }
  }
  return false;
}

export function currentAlignment(editor) {
  return ALIGNMENTS.find((align) => editor.isActive({ textAlign: align })) ?? 'left';
}

export function currentFont(editor) {
  const family = editor.getAttributes('textStyle').fontFamily;
  return FONTS.find((font) => font.family === family)?.id ?? 'default';
}

export function setFont(editor, fontId) {
  const font = FONTS.find((f) => f.id === fontId);
  if (!font?.family) return editor.chain().focus().unsetFontFamily().run();
  return editor.chain().focus().setFontFamily(font.family).run();
}

export function toggleHighlight(editor, color) {
  if (editor.getAttributes('noteHighlight').color === color) {
    return editor.chain().focus().unsetNoteHighlight().run();
  }
  return editor.chain().focus().setNoteHighlight(color).run();
}

export function currentTextColor(editor) {
  return editor.getAttributes('textColor').color ?? null;
}

// Picking the colour the text already has removes it again.
export function toggleTextColor(editor, color) {
  if (!color || currentTextColor(editor) === color) return editor.chain().focus().unsetTextColor().run();
  return editor.chain().focus().setTextColor(color).run();
}

const LIST_ITEM_TYPES = ['listItem', 'taskItem'];

export function canIndent(editor) {
  return LIST_ITEM_TYPES.some((type) => editor.can().sinkListItem(type));
}

export function canOutdent(editor) {
  return LIST_ITEM_TYPES.some((type) => editor.can().liftListItem(type));
}

export function indent(editor) {
  const type = LIST_ITEM_TYPES.find((t) => editor.can().sinkListItem(t));
  return type ? editor.chain().focus().sinkListItem(type).run() : false;
}

export function outdent(editor) {
  const type = LIST_ITEM_TYPES.find((t) => editor.can().liftListItem(t));
  return type ? editor.chain().focus().liftListItem(type).run() : false;
}

export function insertTable(editor) {
  return editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: false }).run();
}

// Accepts "example.com" as well as full URLs. Returns null for empty input.
export function normalizeUrl(input) {
  const value = input.trim();
  if (!value) return null;
  if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
  return `https://${value}`;
}
