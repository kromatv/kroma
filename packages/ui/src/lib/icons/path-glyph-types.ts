/** One path of a glyph: its outline alone, or with paint that is its own. */
export type GlyphPath =
  | string
  | Readonly<{ d: string; fill?: string; stroke?: string; opacity?: string }>;

/** What a path glyph draws with; the outline weight's prop differs by platform. */
export interface PathGlyphProps {
  size?: number;
  color?: string;
  stroke?: number;
  strokeWidth?: number;
  opacity?: number | string;
  style?: object;
  className?: string;
}
