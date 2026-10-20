// Mermaid is large, so it is loaded only the first time a note contains a diagram.

let mermaidPromise = null;
let renderCount = 0;

function loadMermaid() {
  mermaidPromise ??= import('mermaid').then(({ default: mermaid }) => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict', // sanitises labels: diagram code can come from the AI or the web
      theme: dark ? 'dark' : 'neutral',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    });
    return mermaid;
  });
  return mermaidPromise;
}

// Turns Mermaid source into an SVG string. Throws if the source has a syntax error.
export async function renderMermaid(code) {
  const mermaid = await loadMermaid();
  renderCount += 1;
  const { svg } = await mermaid.render(`mermaid-diagram-${renderCount}`, code);
  return svg;
}
