import { mergeAttributes, wrappingInputRule } from '@tiptap/core';
import { BulletList } from '@tiptap/extension-list';

// Shortcuts for lists live in NotesShortcuts (Apple Notes key combos), so the defaults are removed here.

// Bulleted list (•). Typing "* " starts one; "- " is kept for the dashed list.
export const NotesBulletList = BulletList.extend({
  addKeyboardShortcuts() {
    return {};
  },
  addInputRules() {
    return [wrappingInputRule({ find: /^\s*([*•])\s$/, type: this.type })];
  },
});

// Dashed list (–), one of Apple Notes' list styles. Typing "- " starts one.
export const DashedList = BulletList.extend({
  name: 'dashedList',

  parseHTML() {
    return [{ tag: 'ul[data-type="dashedList"]', priority: 60 }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['ul', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, { 'data-type': 'dashedList' }), 0];
  },

  addCommands() {
    return {
      toggleDashedList:
        () =>
        ({ commands }) =>
          commands.toggleList(this.name, this.options.itemTypeName, this.options.keepMarks),
    };
  },

  addKeyboardShortcuts() {
    return {};
  },

  addInputRules() {
    return [wrappingInputRule({ find: /^\s*(-)\s$/, type: this.type })];
  },
});
