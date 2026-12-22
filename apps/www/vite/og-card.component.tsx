// `@kromatv/ui/tokens/colors`, not `@kromatv/ui/tokens`: this module is loaded by
// Vite config's own loader, which externalizes bare specifiers to Node, and
// Node cannot resolve the extensionless re-exports inside that barrel. The
// kit exports the token leaf as its own subpath for exactly this.
import { colors } from '@kromatv/ui/tokens/colors';

<<<<<<< HEAD
// Rendered by Takumi (JSX -> PNG), which lays out flexbox only: every element
// with more than one child needs an explicit `display: flex`.
=======
// Rendered by Satori (JSX -> SVG) rather than a headless browser, so this is
// a real .tsx instead of an HTML string, and needs no Chromium and no network.
//
// Satori implements a SUBSET of CSS: flexbox only (no grid, no float), and
// every element with more than one child needs an explicit `display: flex`.
// Also worth knowing before editing:
//
//   * `background-clip: text` is not supported, so the accent words are
//     painted in solid `colors.accent` rather than the page's amber gradient.
//   * There is no `text-wrap: balance`, so the headline's line break is
//     authored (see `title`), not negotiated by the layout engine.

// Parsed by the site's own marker parser rather than a regex here, so the
// card and the pages cannot disagree about what `[…]` means. `lib/rich` is
// dependency-free, which is what makes it safe to pull into this renderer.
function Headline({ text }: Readonly<{ text: string }>) {
  const runs = parseRich(text);
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        fontFamily: 'Schibsted Grotesk',
        fontSize: 60,
        fontWeight: 800,
        lineHeight: 1.04,
        letterSpacing: '-0.02em',
        color: colors.text,
        maxWidth: 720,
      }}
    >
      {runs.map((run, i) =>
        run.kind === 'accent' ? (
          // oxlint-disable-next-line react/no-array-index-key -- positional runs of one immutable string
          <span key={i} style={{ color: colors.accent }}>
            {run.value}
          </span>
        ) : (
          // oxlint-disable-next-line react/no-array-index-key -- positional runs of one immutable string
          <span key={i}>{run.value}</span>
        ),
      )}
    </div>
  );
}

function Wheel({ size }: Readonly<{ size: number }>) {
  const paths = [
    'M209 32.96 L209 0 A50 50 0 0 1 252.3 25 L223.76 41.48 A17.045 17.045 0 0 0 209 32.96 Z',
    'M223.76 41.48 L252.3 25 A50 50 0 0 1 252.3 75 L223.76 58.52 A17.045 17.045 0 0 0 223.76 41.48 Z',
    'M223.76 58.52 L252.3 75 A50 50 0 0 1 209 100 L209 67.05 A17.045 17.045 0 0 0 223.76 58.52 Z',
    'M209 67.05 L209 100 A50 50 0 0 1 165.7 75 L194.24 58.52 A17.045 17.045 0 0 0 209 67.05 Z',
    'M194.24 58.52 L165.7 75 A50 50 0 0 1 165.7 25 L194.24 41.48 A17.045 17.045 0 0 0 194.24 58.52 Z',
    'M194.24 41.48 L165.7 25 A50 50 0 0 1 209 0 L209 32.96 A17.045 17.045 0 0 0 194.24 41.48 Z',
  ];
  return (
    // `role`/`aria-label` rather than a <title> child: Satori lays this tree out
    // and rasterises it, so a title element would be measured as content, while
    // the attributes are ignored. The card's real alt text is the og:image:alt the
    // page's <head> carries.
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="KROMA">
      <g transform="translate(-159 0)">
        {paths.map((d, i) => (
          <path key={d} d={d} fill={WHEEL_COLORS[i]} />
        ))}
      </g>
    </svg>
  );
}
>>>>>>> feat/schibsted-title-font

export interface OgCardProps {
  title: string;
  sub: string;
  /** The light behind the words, as a `data:` URL. */
  beams: string;
  /** The KROMA name, as a `data:` URL. */
  lockup: string;
}

const FILL = { position: 'absolute', top: 0, left: 0, width: 1200, height: 630 } as const;

export function OgCard({ title, sub, beams, lockup }: Readonly<OgCardProps>) {
  return (
    <div style={{ ...FILL, display: 'flex', backgroundColor: '#050507' }}>
      <img src={beams} alt="" style={FILL} />
      <div
        style={{
          ...FILL,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
        }}
      >
        <img src={lockup} alt="" width={247} height={54} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div
            style={{
              fontFamily: 'Schibsted Grotesk',
<<<<<<< HEAD
              fontSize: 84,
=======
              fontSize: 72,
>>>>>>> feat/schibsted-title-font
              fontWeight: 800,
              lineHeight: 1,
              letterSpacing: '-0.035em',
              color: colors.text,
              maxWidth: 860,
            }}
          >
            {title}
          </div>
          <div style={{ fontFamily: 'Hanken Grotesk', fontSize: 32, color: colors.text }}>
            {sub}
          </div>
        </div>
      </div>
    </div>
  );
}
