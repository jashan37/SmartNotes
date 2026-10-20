import { Extension } from '@tiptap/core';
import { applyStyle, insertTable, toggleHighlight, toggleTaskChecked } from '../formatting.js';

// Apple Notes keyboard shortcuts. High priority so they win over TipTap's defaults
// (for example Shift+Mod+B is Body here, not Block Quote).
// Some combos (like Shift+Mod+T) are reserved by certain browsers and may not reach the page.
export const NotesShortcuts = Extension.create({
  name: 'notesShortcuts',
  priority: 1000,

  addKeyboardShortcuts() {
    const style = (id) => () => applyStyle(this.editor, id);

    return {
      'Mod-Shift-t': style('title'),
      'Mod-Shift-h': style('heading'),
      'Mod-Shift-j': style('subheading'),
      'Mod-Shift-b': style('body'),
      'Mod-Shift-m': style('mono'),
      'Mod-Shift-7': style('bullet'),
      'Mod-Shift-8': style('dashed'),
      'Mod-Shift-9': style('numbered'),
      'Mod-Shift-l': style('checklist'),
      "Mod-'": style('quote'),
      'Mod-Shift-x': () => this.editor.chain().focus().toggleStrike().run(),
      'Mod-Shift-e': () => toggleHighlight(this.editor, 'purple'),
      'Mod-Shift-u': () => toggleTaskChecked(this.editor),
      'Mod-Alt-t': () => insertTable(this.editor),
    };
  },
});
