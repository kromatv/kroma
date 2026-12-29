import { ItemId, ShowId } from '@kromatv/client/media';
import {
  type AnchorRect,
  classes,
  ease,
  GlideView,
  GrowView,
  radius,
  styles,
  usePainted,
  useSettledValue,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { TitleBackdrop } from '#web/features/catalog/detail/pages/title-backdrop.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import type { Growth, TitleAddress } from './growths';
import { useGrowth } from './use-growth.hook';

const GROW_MS = 420;
const REVEAL_MS = 260;
const SHRINK_MS = 360;
const COVER_MS = 110;
const PATIENCE_MS = 1600;

const s = styles({
  layer: { position: 'fixed', bottom: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 30 },
  fill: { fill: true },
  ground: { fill: true, bg: 'bg' },
  face: { fill: true, center: true },
  picture: { flexShrink: 0, objectFit: 'cover' },
});

interface LayerProps {
  growth: Growth;
  open: boolean;
  /** Whether it hides the page under it, and how long it takes to change its mind. */
  seen: boolean;
  fade: { ms: number; delay?: number };
  ms: number;
  onPictured?: () => void;
}

function useBackdrop({ kind, id }: TitleAddress): { known: boolean; src: string | null } {
  const { client, queries } = useWebRuntime();
  const { catalogQueries } = queries;
  const film = useQuery({ ...catalogQueries.item(ItemId.parse(id)), enabled: kind === 'movie' });
  const show = useQuery({
    ...catalogQueries.showBundle(ShowId.parse(id)),
    enabled: kind === 'show',
  });
  const held = film.data ?? show.data?.detail.show;
  return { known: Boolean(held), src: held ? client.media.artwork.backdropFor(held) : null };
}

const within = (box: AnchorRect, frame: AnchorRect) => ({
  ...box,
  left: box.left - frame.left,
  top: box.top - frame.top,
  radius: radius.xl,
});

type FaceProps = Pick<LayerProps, 'growth' | 'open' | 'ms'>;

function TileFace({ growth: { tile, frame }, open, ms }: Readonly<FaceProps>) {
  const across = frame.width / tile.box.width;
  const down = frame.height / tile.box.height;
  const size = Math.min(across, down);
  const fade = open ? { ms: ms / 2 } : { ms: ms * 0.35, delay: ms * 0.4 };
  return (
    <GlideView opacity={open ? 0 : 1} {...fade} easing={ease.linear} style={s.fill}>
      <GlideView
        scale={open ? 1 + Math.max(across, down) - size : 1}
        ms={ms}
        easing={ease.turn}
        style={s.face}
      >
        <img
          src={tile.src}
          alt=""
          decoding="sync"
          draggable={false}
          className={classes(s.picture)}
          style={{ width: tile.box.width * size, height: tile.box.height * size }}
        />
      </GlideView>
    </GlideView>
  );
}

function Ground({ open, ms }: Readonly<Pick<LayerProps, 'open' | 'ms'>>) {
  const fade = open ? { ms: COVER_MS } : { ms: ms / 2, delay: ms / 2 };
  return <GlideView opacity={open ? 1 : 0} {...fade} easing={ease.out} style={s.ground} />;
}

type SightProps = Pick<LayerProps, 'growth' | 'open' | 'ms' | 'onPictured'>;

function PageFace({ growth: { title }, open, ms, onPictured }: Readonly<SightProps>) {
  const { src } = useBackdrop(title);
  return (
    <GlideView
      opacity={open ? 1 : 0}
      ms={0}
      delay={open ? 0 : ms * 0.8}
      easing={ease.linear}
      style={s.fill}
    >
      <TitleBackdrop id={title.id} src={src} onLoad={onPictured} />
    </GlideView>
  );
}

function Layer({ growth, open, seen, fade, ms, onPictured }: Readonly<LayerProps>) {
  const { frame, tile } = growth;
  const { left, top, width, height } = frame;
  const grow = { box: within(tile.box, frame), open, size: { width, height }, ms };
  return (
    <div aria-hidden className={classes(s.layer)} style={{ left, top, width }}>
      <GlideView opacity={seen ? 1 : 0} {...fade} easing={ease.out} style={s.fill}>
        <Ground open={open} ms={ms} />
        <div style={{ position: 'relative', width, height }}>
          <GrowView {...grow} easing={ease.turn}>
            <PageFace growth={growth} open={open} ms={ms} onPictured={onPictured} />
            <TileFace growth={growth} open={open} ms={ms} />
          </GrowView>
        </div>
      </GlideView>
    </div>
  );
}

function useSeenPicture(title: TitleAddress) {
  const { known, src } = useBackdrop(title);
  const [loaded, setLoaded] = useState(false);
  return { pictured: loaded || (known && src === null), onPictured: () => setLoaded(true) };
}

function GoingIn({ growth }: Readonly<{ growth: Growth }>) {
  const open = usePainted({ ready: true });
  const grown = useSettledValue(open, GROW_MS);
  const late = useSettledValue(open, PATIENCE_MS);
  const { pictured, onPictured } = useSeenPicture(growth.title);
  const over = usePainted({ ready: late || (grown && pictured && growth.landed) });
  const gone = useSettledValue(over, REVEAL_MS);
  return gone ? null : (
    <Layer
      growth={growth}
      open={open}
      seen={!over}
      fade={{ ms: REVEAL_MS }}
      ms={GROW_MS}
      onPictured={onPictured}
    />
  );
}

function GoingBack({ growth }: Readonly<{ growth: Growth }>) {
  const seen = usePainted({ ready: true });
  const late = useSettledValue(seen, PATIENCE_MS);
  const away = usePainted({ ready: growth.landed || late });
  const gone = useSettledValue(away, SHRINK_MS);
  const { home } = growth;
  const leaves = { ms: COVER_MS, delay: home ? SHRINK_MS - COVER_MS : 0 };
  return gone ? null : (
    <Layer
      growth={growth}
      open={!(away && home)}
      seen={seen && !away}
      fade={away ? leaves : { ms: COVER_MS }}
      ms={SHRINK_MS}
    />
  );
}

/** The picture of a title that grows out of its tile into the title's own page, over the two pages,
 *  and goes back to it with the viewer. It stands where a page begins. */
export function TitleGrowth() {
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const growth = useGrowth({ stage, coverMs: COVER_MS });
  const Way = growth?.way === 'in' ? GoingIn : GoingBack;
  return (
    <div ref={setStage}>
      {growth ? <Way key={`${growth.way} ${growth.visit}`} growth={growth} /> : null}
    </div>
  );
}
