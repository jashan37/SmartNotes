import { createDocument } from '@tiptap/core';
import { Fragment } from '@tiptap/pm/model';

// Pairs of [oldIndex, newIndex] for blocks that are equal in both lists (longest common subsequence).
function unchangedPairs(oldNodes, newNodes) {
  const rows = oldNodes.length;
  const cols = newNodes.length;
  const table = Array.from({ length: rows + 1 }, () => new Uint32Array(cols + 1));
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      table[i][j] = oldNodes[i].eq(newNodes[j]) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const pairs = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (oldNodes[i].eq(newNodes[j])) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return pairs;
}

/**
 * Shows `html` in the editor by replacing only the top-level blocks that differ.
 * Unchanged paragraphs, photos and diagrams keep their place on screen: nothing flickers
 * or redraws, and the scroll position stays put, so an AI edit to one paragraph looks like
 * exactly that, not like the whole note being rewritten.
 *
 * history: whether the change is an undo step. emitUpdate: whether autosave sees it.
 */
export function applyHtml(editor, html, { history = false, emitUpdate = false } = {}) {
  const { state } = editor;
  const next = createDocument(html, editor.schema, editor.options.parseOptions);

  const oldBlocks = [];
  state.doc.forEach((node, pos) => oldBlocks.push({ node, pos }));
  const newNodes = [];
  next.forEach((node) => newNodes.push(node));

  // Skip the unchanged start and end first; usually only a few blocks in the middle differ.
  let head = 0;
  while (head < oldBlocks.length && head < newNodes.length && oldBlocks[head].node.eq(newNodes[head])) head += 1;
  let tail = 0;
  while (
    tail < oldBlocks.length - head &&
    tail < newNodes.length - head &&
    oldBlocks[oldBlocks.length - 1 - tail].node.eq(newNodes[newNodes.length - 1 - tail])
  ) {
    tail += 1;
  }

  const oldMiddle = oldBlocks.slice(head, oldBlocks.length - tail);
  const newMiddle = newNodes.slice(head, newNodes.length - tail);
  if (oldMiddle.length === 0 && newMiddle.length === 0) return;

  // Runs of changed blocks between the unchanged ones.
  const pairs = unchangedPairs(
    oldMiddle.map((block) => block.node),
    newMiddle,
  );
  const changes = [];
  let i = 0;
  let j = 0;
  for (const [keepOld, keepNew] of [...pairs, [oldMiddle.length, newMiddle.length]]) {
    if (keepOld > i || keepNew > j) changes.push({ oldFrom: i, oldTo: keepOld, newFrom: j, newTo: keepNew });
    i = keepOld + 1;
    j = keepNew + 1;
  }

  // Apply from the end of the note backwards, so earlier positions stay valid.
  const endOfMiddle = tail > 0 ? oldBlocks[oldBlocks.length - tail].pos : state.doc.content.size;
  const tr = state.tr;
  for (const change of changes.reverse()) {
    const from = change.oldFrom < oldMiddle.length ? oldMiddle[change.oldFrom].pos : endOfMiddle;
    const last = oldMiddle[change.oldTo - 1];
    const to = change.oldTo > change.oldFrom ? last.pos + last.node.nodeSize : from;
    tr.replaceWith(from, to, Fragment.fromArray(newMiddle.slice(change.newFrom, change.newTo)));
  }

  tr.setMeta('addToHistory', history).setMeta('preventUpdate', !emitUpdate);
  editor.view.dispatch(tr);
}
