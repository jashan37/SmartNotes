import { Mark, mergeAttributes } from '@tiptap/core';

export const HIGHLIGHT_COLORS = ['purple', 'pink', 'orange', 'mint', 'blue'];

// Coloured text highlight, like Apple Notes. The colour is stored by name and styled in CSS,
// so it adapts to light and dark mode.
export const NoteHighlight = Mark.create({
  name: 'noteHighlight',

  addAttributes() {
    return {
      color: {
        default: HIGHLIGHT_COLORS[0],
        parseHTML: (element) => element.getAttribute('data-color'),
        renderHTML: (attributes) => ({ 'data-color': attributes.color }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'mark[data-color]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes(HTMLAttributes, { class: 'note-highlight' }), 0];
  },

  addCommands() {
    return {
      setNoteHighlight:
        (color) =>
        ({ commands }) =>
          commands.setMark(this.name, { color }),
      unsetNoteHighlight:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});
