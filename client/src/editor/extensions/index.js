import { TaskItem } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { TextAlign } from '@tiptap/extension-text-align';
import { FontFamily, TextStyle } from '@tiptap/extension-text-style';
import { Placeholder } from '@tiptap/extensions';
import { StarterKit } from '@tiptap/starter-kit';
import { AiCursor } from './AiCursor.js';
import { NotesTaskList } from './checklist.js';
import { DashedList, NotesBulletList } from './lists.js';
import { MermaidDiagram } from './MermaidDiagram.js';
import { NoteHighlight } from './NoteHighlight.js';
import { NotesShortcuts } from './NotesShortcuts.js';

export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] }, // Title, Heading, Subheading
    bulletList: false, // replaced by NotesBulletList
    code: false, // Apple Notes has no inline code
    horizontalRule: false, // ...and no horizontal rules ("---" would clash with dashed lists)
    codeBlock: { HTMLAttributes: { class: 'monostyled' } },
    link: {
      openOnClick: false, // clicking places the cursor; Cmd/Ctrl+click opens (see NoteView)
      enableClickSelection: true,
      autolink: true,
      defaultProtocol: 'https',
      HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
    },
    listKeymap: {
      listTypes: [
        { itemName: 'listItem', wrapperNames: ['bulletList', 'orderedList', 'dashedList'] },
        { itemName: 'taskItem', wrapperNames: ['taskList'] },
      ],
    },
  }),
  NotesBulletList,
  DashedList,
  NotesTaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: false } }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TextStyle,
  FontFamily,
  NoteHighlight,
  MermaidDiagram,
  AiCursor,
  Placeholder.configure({
    // Like a new Apple Note: an empty first line in Title style.
    placeholder: ({ node, pos }) => (pos === 0 && node.type.name === 'heading' ? 'Title' : ''),
    showOnlyCurrent: false,
  }),
  NotesShortcuts,
];
