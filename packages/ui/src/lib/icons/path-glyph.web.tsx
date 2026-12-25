import type { GlyphPath, PathGlyphProps } from './path-glyph-types';

type Paint = (color: string, weight: number) => object;

const pen: Paint = (color, weight) => ({
  fill: 'none',
  stroke: color,
  strokeWidth: weight,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
});

const ink: Paint = (color) => ({ fill: color });

function pathGlyph(slug: string, paths: readonly GlyphPath[], paint: Paint) {
  const name = `tabler-icon tabler-icon-${slug}`;
  const drawing = paths.map((path) =>
    typeof path === 'string' ? <path key={path} d={path} /> : <path key={path.d} {...path} />,
  );
  function PathGlyph({
    size = 24,
    color = 'currentColor',
    stroke = 2,
    className,
    style,
  }: Readonly<PathGlyphProps>) {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={className ? `${name} ${className}` : name}
        {...paint(color, stroke)}
        style={style}
      >
        {drawing}
      </svg>
    );
  }
  PathGlyph.displayName = slug;
  return PathGlyph;
}

/** A glyph drawn with a pen: `outline('check', 'M5 12l5 5l10 -10')`. */
export const outline = (slug: string, ...paths: readonly GlyphPath[]) =>
  pathGlyph(slug, paths, pen);

/** A glyph drawn as solid shapes. */
export const filled = (slug: string, ...paths: readonly GlyphPath[]) => pathGlyph(slug, paths, ink);
