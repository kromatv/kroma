import type { Highlight, Release } from '@kromatv/client/releases';

export function highlight(title: string): Highlight {
  return { title, body: `${title}, in one paragraph.` };
}

export function pictured(title: string): Highlight {
  return { ...highlight(title), image: { url: `https://example.test/${title}.webp`, alt: title } };
}

/** Version 0.1.39 with no notes but for `over`. */
export function release(over: Partial<Release> = {}): Release {
  return { version: '0.1.39', action: [], highlights: [], fixed: [], owner: [], ...over };
}
