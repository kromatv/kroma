const ICON_MAX_BYTES = 64 * 1024;
const SVG = 'data:image/svg+xml;base64,';
const PNG = 'data:image/png;base64,';
const PNG_SIGNATURE = '\x89PNG\r\n\x1a\n';
const ACTIVE_SVG = [
  /<(?:script|foreignobject|iframe|embed|object)/i,
  /\son[a-z]+\s*=/i,
  /javascript:/i,
  /(?:href|src)\s*=\s*["']?(?!#)[^\s"'>]/i,
];

function decoded(base64: string): string | null {
  try {
    const bytes = atob(base64);
    return bytes.length <= ICON_MAX_BYTES ? bytes : null;
  } catch {
    return null;
  }
}

function isStillSvg(text: string): boolean {
  return (
    /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(text) &&
    !ACTIVE_SVG.some((pattern) => pattern.test(text))
  );
}

function svgIcon(icon: string): string | null {
  const text = decoded(icon.slice(SVG.length));
  return text !== null && isStillSvg(text) ? icon : null;
}

function pngIcon(icon: string): string | null {
  return decoded(icon.slice(PNG.length))?.startsWith(PNG_SIGNATURE) ? icon : null;
}

/**
 * A community module's icon, kept only when it is an inline SVG or PNG of at
 * most 64 KB, and an SVG with no script, event handler, embedded document or
 * reference outside itself; `null` otherwise. The page draws it as an image,
 * never as a document, and from the page itself, never from the author's host.
 */
export function safeIcon(icon: string | null | undefined): string | null {
  if (icon?.startsWith(SVG)) {
    return svgIcon(icon);
  }
  if (icon?.startsWith(PNG)) {
    return pngIcon(icon);
  }
  return null;
}
