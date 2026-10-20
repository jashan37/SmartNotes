import { Mark, mergeAttributes } from '@tiptap/core';

// A small, curated palette: enough to make notes lively without turning them into a rainbow.
export const TEXT_COLORS = ['red', 'orange', 'green', 'blue', 'purple', 'gray'];

// Coloured text. Stored by name (<span data-text-color="blue">) and styled in CSS, so the
// colours adjust for dark mode.
export const NoteTextColor = Mark.create({
  name: 'textColor',

  addAttributes() {
    return {
      color: {
        default: TEXT_COLORS[0],
        parseHTML: (element) => element.getAttribute('data-text-color'),
        renderHTML: (attributes) => ({ 'data-text-color': attributes.color }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-text-color]',
        getAttrs: (element) => (TEXT_COLORS.includes(element.getAttribute('data-text-color')) ? {} : false),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'text-color' }), 0];
  },

  addCommands() {
    return {
      setTextColor:
        (color) =>
        ({ commands }) =>
          commands.setMark(this.name, { color }),
      unsetTextColor:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});
