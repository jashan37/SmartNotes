// Turns a note (the TipTap JSON the editor saves) into Markdown or plain text,
// for the export feature: GET /api/notes/:id/export?format=md|txt

const LIST_TYPES = ['bulletList', 'dashedList', 'orderedList', 'taskList'];

// Bold, italic, strikethrough and links. Colours and highlights have no Markdown version, so they're dropped.
function applyMarks(text, marks = []) {
  let result = text;
  let link = null;

  for (const mark of marks) {
    if (mark.type === 'bold') result = `**${result}**`;
    if (mark.type === 'italic') result = `*${result}*`;
    if (mark.type === 'strike') result = `~~${result}~~`;
    if (mark.type === 'link') link = mark.attrs?.href;
  }

  return link ? `[${result}](${link})` : result;
}

// The text inside a paragraph or heading.
function inlineText(nodes = [], markdown) {
  let result = '';

  for (const node of nodes) {
    if (node.type === 'hardBreak') {
      result += markdown ? '  \n' : '\n';
    } else if (node.type === 'text' && node.text) {
      result += markdown ? applyMarks(node.text, node.marks) : node.text;
    }
  }

  return result;
}

function listMarker(list, item, index, markdown) {
  if (item.type === 'taskItem') {
    if (markdown) return item.attrs?.checked ? '- [x] ' : '- [ ] ';
    return item.attrs?.checked ? '[x] ' : '[ ] ';
  }
  if (list.type === 'orderedList') return `${(list.attrs?.start ?? 1) + index}. `;
  if (markdown) return '- ';
  return list.type === 'dashedList' ? '– ' : '• ';
}

// Lists can be nested, so this calls itself for a list inside a list item.
function listToText(list, indent, markdown) {
  const lines = [];

  (list.content ?? []).forEach((item, index) => {
    const marker = listMarker(list, item, index, markdown);

    (item.content ?? []).forEach((child, childIndex) => {
      if (LIST_TYPES.includes(child.type)) {
        lines.push(listToText(child, indent + '    ', markdown));
      } else if (childIndex === 0) {
        lines.push(indent + marker + inlineText(child.content, markdown));
      } else {
        // a second paragraph in the same item lines up with the text above it
        lines.push(indent + ' '.repeat(marker.length) + inlineText(child.content, markdown));
      }
    });
  });

  return lines.join('\n');
}

function tableToText(table, markdown) {
  const rows = (table.content ?? []).map((row) =>
    (row.content ?? []).map((cell) => {
      const text = (cell.content ?? []).map((p) => inlineText(p.content, markdown)).join(' ');
      return markdown ? text.replace(/\|/g, '\\|') : text;
    }),
  );
  if (rows.length === 0) return '';

  if (!markdown) return rows.map((cells) => cells.join('\t')).join('\n');

  // Markdown tables need a "| --- |" line under the first row
  const lines = rows.map((cells) => `| ${cells.join(' | ')} |`);
  lines.splice(1, 0, `| ${rows[0].map(() => '---').join(' | ')} |`);
  return lines.join('\n');
}

function blockToText(node, markdown, baseUrl) {
  switch (node.type) {
    case 'heading': {
      const text = inlineText(node.content, markdown);
      if (!markdown || !text) return text;
      return `${'#'.repeat(node.attrs?.level ?? 1)} ${text}`;
    }

    case 'paragraph':
      return inlineText(node.content, markdown);

    case 'bulletList':
    case 'dashedList':
    case 'orderedList':
    case 'taskList':
      return listToText(node, '', markdown);

    case 'blockquote': {
      const inner = (node.content ?? []).map((child) => blockToText(child, markdown, baseUrl)).join('\n');
      return inner
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
    }

    case 'codeBlock': {
      const code = inlineText(node.content, false);
      return markdown ? '```\n' + code + '\n```' : code;
    }

    case 'mermaidDiagram': {
      const code = node.attrs?.code ?? '';
      return markdown ? '```mermaid\n' + code + '\n```' : code;
    }

    case 'table':
      return tableToText(node, markdown);

    case 'image': {
      const alt = node.attrs?.alt || 'Image';
      if (!markdown) return `[${alt}]`;
      // uploaded photos are saved as "/api/uploads/<id>", so add the site's address in front
      let src = node.attrs?.src ?? '';
      if (src.startsWith('/')) src = baseUrl + src;
      return `![${alt}](${src})`;
    }

    default:
      return inlineText(node.content, markdown);
  }
}

function convert(doc, markdown, baseUrl = '') {
  const blocks = (doc?.content ?? []).map((node) => blockToText(node, markdown, baseUrl));

  // one blank line between blocks, and never more than one in a row
  return blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function noteToMarkdown(doc, baseUrl) {
  return convert(doc, true, baseUrl);
}

export function noteToPlainText(doc) {
  return convert(doc, false);
}
