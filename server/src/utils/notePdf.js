import PDFDocument from 'pdfkit';
import { findFile, readFile } from '../services/fileStorage.js';

// Draws a note (TipTap JSON) into a PDF with pdfkit, for GET /api/notes/:id/export?format=pdf
// pdfkit's built-in fonts (Helvetica, Courier) are used, so no font files are needed.

const FONTS = {
  regular: 'Helvetica',
  bold: 'Helvetica-Bold',
  italic: 'Helvetica-Oblique',
  boldItalic: 'Helvetica-BoldOblique',
  mono: 'Courier',
};
const HEADING_SIZES = { 1: 22, 2: 17, 3: 14 };
const BODY_SIZE = 11;
const LIST_TYPES = ['bulletList', 'dashedList', 'orderedList', 'taskList'];
const UPLOAD_SRC = /^\/api\/uploads\/([a-f\d]{24})$/i;

function fontFor(bold, italic) {
  if (bold && italic) return FONTS.boldItalic;
  if (bold) return FONTS.bold;
  if (italic) return FONTS.italic;
  return FONTS.regular;
}

// All the text inside a node, e.g. a table cell.
function plainText(node) {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(plainText).join(' ');
}

// Writes one line of rich text. Each piece of text is written with `continued: true`
// so pdfkit keeps them on the same line and only changes the font between them.
function writeInline(doc, nodes = [], { bold = false, prefix = '' } = {}) {
  const parts = [];
  if (prefix) parts.push({ text: prefix });

  for (const node of nodes) {
    if (node.type === 'hardBreak') parts.push({ text: '\n' });
    if (node.type === 'text' && node.text) parts.push({ text: node.text, marks: node.marks ?? [] });
  }

  // an empty paragraph is just a blank line
  if (parts.length === 0) {
    doc.moveDown(0.5);
    return;
  }

  parts.forEach((part, index) => {
    const marks = (part.marks ?? []).map((mark) => mark.type);
    const link = part.marks?.find((mark) => mark.type === 'link')?.attrs?.href ?? null;

    doc
      .font(fontFor(bold || marks.includes('bold'), marks.includes('italic')))
      .fillColor(link ? '#1a5fb4' : 'black')
      .text(part.text, {
        continued: index < parts.length - 1,
        underline: marks.includes('underline') || Boolean(link),
        strike: marks.includes('strike'),
        link,
      });
  });
}

function listMarker(list, item, index) {
  if (item.type === 'taskItem') return item.attrs?.checked ? '[x]  ' : '[  ]  ';
  if (list.type === 'orderedList') return `${(list.attrs?.start ?? 1) + index}.  `;
  if (list.type === 'dashedList') return '–  ';
  return '•  ';
}

// Nested lists are indented a bit more each level.
function writeList(doc, list, depth) {
  const left = doc.page.margins.left;

  (list.content ?? []).forEach((item, index) => {
    (item.content ?? []).forEach((child, childIndex) => {
      if (LIST_TYPES.includes(child.type)) {
        writeList(doc, child, depth + 1);
        return;
      }
      doc.x = left + depth * 18;
      writeInline(doc, child.content, { prefix: childIndex === 0 ? listMarker(list, item, index) : '' });
    });
  });

  doc.x = left;
}

// A simple grid: every column gets the same width, and each row is as tall as its tallest cell.
function writeTable(doc, table) {
  const rows = (table.content ?? [])
    .map((row) => (row.content ?? []).map((cell) => ({ text: plainText(cell), header: cell.type === 'tableHeader' })))
    .filter((row) => row.length > 0);
  if (rows.length === 0) return;

  const left = doc.page.margins.left;
  const columns = Math.max(...rows.map((row) => row.length));
  const columnWidth = (doc.page.width - left - doc.page.margins.right) / columns;
  const padding = 5;

  doc.fontSize(10);

  for (const row of rows) {
    const heights = row.map((cell) =>
      doc.font(cell.header ? FONTS.bold : FONTS.regular).heightOfString(cell.text || ' ', { width: columnWidth - padding * 2 }),
    );
    const rowHeight = Math.max(...heights) + padding * 2;

    if (doc.y + rowHeight > doc.page.height - doc.page.margins.bottom) doc.addPage();
    const top = doc.y;

    row.forEach((cell, index) => {
      const x = left + index * columnWidth;
      doc.rect(x, top, columnWidth, rowHeight).strokeColor('#bbbbbb').stroke();
      doc
        .font(cell.header ? FONTS.bold : FONTS.regular)
        .fillColor('black')
        .text(cell.text, x + padding, top + padding, { width: columnWidth - padding * 2 });
    });

    doc.x = left;
    doc.y = top + rowHeight;
  }

  doc.fontSize(BODY_SIZE);
}

function writeImage(doc, node, images) {
  const id = UPLOAD_SRC.exec(node.attrs?.src ?? '')?.[1];
  const buffer = images.get(id);

  // photos from other websites (or GIF/WebP, which pdfkit can't draw) are shown as a label
  if (!buffer) {
    doc.font(FONTS.italic).fillColor('#888888').text(`[Image: ${node.attrs?.alt || 'photo'}]`);
    return;
  }

  const image = doc.openImage(buffer);
  const maxWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const scale = Math.min(1, maxWidth / image.width, 350 / image.height);
  const height = image.height * scale;

  if (doc.y + height > doc.page.height - doc.page.margins.bottom) doc.addPage();
  const top = doc.y;
  doc.image(image, doc.page.margins.left, top, { width: image.width * scale });
  doc.x = doc.page.margins.left;
  doc.y = top + height;
}

function writeBlock(doc, node, images) {
  doc.fontSize(BODY_SIZE).fillColor('black');

  switch (node.type) {
    case 'heading':
      doc.fontSize(HEADING_SIZES[node.attrs?.level] ?? BODY_SIZE);
      writeInline(doc, node.content, { bold: true });
      break;

    case 'paragraph':
      writeInline(doc, node.content);
      break;

    case 'bulletList':
    case 'dashedList':
    case 'orderedList':
    case 'taskList':
      writeList(doc, node, 0);
      break;

    case 'blockquote':
      doc.x += 15;
      for (const child of node.content ?? []) writeBlock(doc, child, images);
      doc.x -= 15;
      break;

    case 'codeBlock':
    case 'mermaidDiagram': {
      const code = node.type === 'codeBlock' ? plainText(node) : (node.attrs?.code ?? '');
      doc.font(FONTS.mono).fontSize(9).text(code);
      break;
    }

    case 'table':
      writeTable(doc, node);
      break;

    case 'image':
      writeImage(doc, node, images);
      break;

    default:
      writeInline(doc, node.content);
  }

  doc.moveDown(0.4);
}

// Loads the note's own uploaded photos from GridFS. Only PNG and JPEG work in pdfkit.
async function loadImages(note) {
  const images = new Map();

  for (const id of note.fileIds ?? []) {
    const file = await findFile(id);
    const isOwnFile = file && String(file.metadata?.owner) === String(note.owner);
    const type = file?.metadata?.contentType;

    if (isOwnFile && (type === 'image/png' || type === 'image/jpeg')) {
      images.set(id, await readFile(id));
    }
  }

  return images;
}

// Builds the PDF and streams it into `output` (the HTTP response).
export async function writeNotePdf(note, output) {
  const images = await loadImages(note);

  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: note.title || 'Untitled note' } });
  doc.pipe(output);

  for (const node of note.content?.content ?? []) {
    writeBlock(doc, node, images);
  }

  doc.end();
}
