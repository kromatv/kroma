// `@kromatv/ui/tokens/colors`, not `@kromatv/ui/tokens`: this module is loaded by
// Vite config's own loader, which externalizes bare specifiers to Node, and
// Node cannot resolve the extensionless re-exports inside that barrel. The
// kit exports the token leaf as its own subpath for exactly this.
import { colors } from '@kromatv/ui/tokens/colors';

// Rendered by Takumi (JSX -> PNG), which lays out flexbox only: every element
// with more than one child needs an explicit `display: flex`.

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
              fontSize: 84,
              fontWeight: 800,
              lineHeight: 1,
              letterSpacing: '-0.035em',
              color: colors.text,
              maxWidth: 940,
              textWrap: 'balance',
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
