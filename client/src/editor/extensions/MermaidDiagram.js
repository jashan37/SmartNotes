import { Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import DiagramView from '../../components/DiagramView.jsx';

// A diagram block. The Mermaid source is stored in the `code` attribute and saved in HTML as
// <div data-type="mermaid">graph TD; A-->B</div>, which is also how the AI writes diagrams.
export const MermaidDiagram = Node.create({
  name: 'mermaidDiagram',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      code: {
        default: '',
        parseHTML: (element) => element.textContent.trim(),
        rendered: false, // written as the element's text below, not as an attribute
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="mermaid"]' }];
  },

  renderHTML({ node }) {
    return ['div', { 'data-type': 'mermaid' }, node.attrs.code];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DiagramView);
  },
});
