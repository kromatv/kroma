// Imports nothing, so a story that reads a view does not pull the design system in.

type View = 'preview' | 'docs' | 'matrix' | `scene:${number}` | `demo:${number}`;

function parseView(raw: string | null | undefined): View | undefined {
  if (!raw) {
    return undefined;
  }
  if (raw === 'matrix' || raw === 'preview' || raw === 'docs') {
    return raw;
  }
  // The old spelling of a scene's index.
  if (/^\d+$/.test(raw)) {
    return `scene:${Number(raw)}`;
  }
  // `scene:1` in a search, `scene-1` in a path.
  const at = /^(scene|demo)[:-](\d+)$/.exec(raw);
  return at ? (`${at[1]}:${Number(at[2])}` as View) : undefined;
}

// Null for the default view, which the address leaves out.
function viewPath(view: View | undefined): string | null {
  if (!view || view === 'preview') {
    return null;
  }
  return view.replace(':', '-');
}

/** Which scene or demo a `scene:N` / `demo:N` view names. Meaningless, and
 * never asked, for `preview` and `matrix`. */
function viewIndex(view: View): number {
  return Number(view.slice(view.indexOf(':') + 1));
}

export type { View };
export { parseView, viewIndex, viewPath };
