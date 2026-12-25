import type { GlyphExports } from './glyphs';

/** All of Tabler, fetched on demand. Null where the platform cannot fetch. */
const everyGlyph: (() => Promise<GlyphExports>) | null = async () =>
  (await import('./every-glyph-source')).EXPORTS;

export { everyGlyph };
