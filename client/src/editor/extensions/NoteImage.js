import { Image } from '@tiptap/extension-image';

// Images are stored by our server (/api/uploads/...). Images pointing anywhere else are dropped,
// so a pasted page or an AI answer can't make the note load pictures from other websites
// (tracking pixels, broken links, or content blocked by the security policy).
export const isStoredImage = (src) => typeof src === 'string' && src.startsWith('/api/uploads/');

export const NoteImage = Image.extend({
  parseHTML() {
    return [{ tag: 'img[src]', getAttrs: (element) => (isStoredImage(element.getAttribute('src')) ? {} : false) }];
  },
}).configure({
  inline: false,
  allowBase64: false,
  HTMLAttributes: { class: 'note-image', loading: 'lazy' },
});
