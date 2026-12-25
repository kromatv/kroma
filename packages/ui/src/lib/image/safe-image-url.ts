const IMAGE_SCHEME = /^(?:https?:|blob:|data:image\/)/i;

/** An artwork URL safe to hand to an `<img src>`, or null. Server-supplied
 * poster and backdrop URLs are third-party input; anything with a scheme must be
 * one that only ever paints (blocks `javascript:` and other DOM-sink schemes). */
export function safeImageUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  // A browser deletes tabs and newlines anywhere in a URL before parsing it, so `java\nscript:`
  // reaches the DOM as `javascript:`.
  const trimmed = url.replace(/[\t\n\r]/g, '').trim();
  if (!trimmed) {
    return null;
  }
  // No scheme: a path on this origin. `//host/x` inherits https.
  if (trimmed.startsWith('/') || !/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return trimmed;
  }
  return IMAGE_SCHEME.test(trimmed) ? trimmed : null;
}
