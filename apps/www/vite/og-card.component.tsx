// `@kromatv/ui/tokens/colors`, not `@kromatv/ui/tokens`: this module is loaded by
// Vite config's own loader, which externalizes bare specifiers to Node, and
// Node cannot resolve the extensionless re-exports inside that barrel. The
// kit exports the token leaf as its own subpath for exactly this.
import { colors } from '@kromatv/ui/tokens/colors';
import type { ShareCardFile } from '../src/lib/share-cards.ts';

// Rendered by Takumi (JSX -> JPEG), which lays out flexbox only: every element
// with more than one child needs an explicit `display: flex`.

export interface OgCardProps {
  card: ShareCardFile;
  /** The picture behind the words, as a `data:` URL. */
  scene: string;
  /** The KROMA name, as a `data:` URL. */
  lockup: string;
}

const FILL = { position: 'absolute', top: 0, left: 0, width: 1200, height: 630 } as const;

const PLACES = {
  left: {
    words: { justifyContent: 'center', alignItems: 'flex-start', gap: 26, paddingLeft: 72 },
    title: { fontSize: 86, maxWidth: 640 },
    sub: { fontSize: 34, maxWidth: 520 },
  },
  top: {
    words: { alignItems: 'center', textAlign: 'center', gap: 24, paddingTop: 46 },
    title: { fontSize: 76, maxWidth: 1120 },
    sub: { fontSize: 32, maxWidth: 900 },
  },
} as const;

export function OgCard({ card, scene, lockup }: Readonly<OgCardProps>) {
  const place = PLACES[card.place];
  return (
    <div style={{ ...FILL, display: 'flex', backgroundColor: '#050507', color: colors.text }}>
      <img src={scene} alt="" style={FILL} />
      <div style={{ ...FILL, display: 'flex', flexDirection: 'column', ...place.words }}>
        <img src={lockup} alt="" width={228} height={50} />
        <div
          style={{
            fontFamily: 'Schibsted Grotesk',
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: '-0.032em',
            textWrap: 'balance',
            ...place.title,
          }}
        >
          {card.title}
        </div>
        {card.sub ? (
          <div style={{ fontFamily: 'Hanken Grotesk', lineHeight: 1.3, ...place.sub }}>
            {card.sub}
          </div>
        ) : null}
      </div>
    </div>
  );
}
