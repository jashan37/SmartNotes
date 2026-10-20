import { TaskList } from '@tiptap/extension-list';

// Checklists are saved as <ul data-type="taskList">. AI models sometimes write the items
// correctly (<li data-type="taskItem">) but forget the attribute on the list itself, so a
// plain <ul> whose items are checklist items is read as a checklist too.
export const NotesTaskList = TaskList.extend({
  parseHTML() {
    return [
      ...(this.parent?.() ?? []),
      {
        tag: 'ul',
        priority: 60, // checked before the bulleted list, which also matches <ul>
        getAttrs: (element) => (element.querySelector(':scope > li[data-type="taskItem"]') ? {} : false),
      },
    ];
  },
});
