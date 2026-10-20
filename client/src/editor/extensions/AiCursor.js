import { Node } from '@tiptap/core';

// The blinking caret shown where the AI is writing. It only exists in the live preview:
// the finished note the AI hands back never contains it, so it is never saved.
export const AiCursor = Node.create({
  name: 'aiCursor',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,

  parseHTML() {
    return [{ tag: 'span[data-ai-cursor]' }];
  },

  renderHTML() {
    return ['span', { 'data-ai-cursor': '', class: 'ai-cursor' }];
  },
});
