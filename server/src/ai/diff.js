// "+12 −3 lines" summaries for AI edits, like a code diff.

const BLOCK_END = /<\/(p|h[1-6]|li|blockquote|pre|tr|div)>|<br\s*\/?>/gi;

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };

export function htmlToLines(html) {
  return html
    .replace(BLOCK_END, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity])
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

// Length of the longest common subsequence of two line lists.
function lcsLength(a, b) {
  let previous = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    const current = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = a[i - 1] === b[j - 1] ? previous[j - 1] + 1 : Math.max(previous[j], current[j - 1]);
    }
    previous = current;
  }
  return previous[b.length];
}

// Counts lines added and removed between two versions of the note.
export function diffStats(beforeHtml, afterHtml) {
  const before = htmlToLines(beforeHtml);
  const after = htmlToLines(afterHtml);

  // Very large notes: skip the exact comparison and estimate from the line counts.
  if (before.length * after.length > 4_000_000) {
    return { added: Math.max(0, after.length - before.length), removed: Math.max(0, before.length - after.length) };
  }

  const common = lcsLength(before, after);
  return { added: after.length - common, removed: before.length - common };
}
