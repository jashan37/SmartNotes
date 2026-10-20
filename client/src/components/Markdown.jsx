import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useMemo } from 'react';

// Links in AI replies open in a new tab, without giving that page access to this one.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

// Renders the AI's chat replies (Markdown). The HTML is sanitised first: the reply can
// contain text taken from web pages, which must never be able to run scripts here.
export default function Markdown({ text }) {
  const html = useMemo(() => DOMPurify.sanitize(marked.parse(text, { breaks: true })), [text]);
  return <div className="markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}
