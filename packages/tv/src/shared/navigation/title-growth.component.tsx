import { entryBackdrop, type HomeEntry, posterColors } from '@kromatv/core';
import {
  type AnchorRect,
  Box,
  boxWithin,
  ease,
  GlideView,
  GrowView,
  Img,
  measureAnchor,
  radius,
  styles,
  tintGradient,
  useFocusServices,
  useHeldRemote,
  usePainted,
  useReducedMotion,
  useSettledValue,
} from '@kromatv/ui/kit';
import { type RefObject, useEffect, useRef } from 'react';
import type { View } from 'react-native';
import { STAGE_H, STAGE_W } from '#tv/shared/stage';
import { COVER_MS, GROW_MS, REVEAL_MS, SHRINK_MS } from './move-stages';
import { useDrawnKey, useMoveStore, useScreenMove } from './moves-context';
import type { StackEntry } from './nav-stack';
import type { ScreenMove } from './screen-moves';
import { useClient } from './tv-client';

/** How long the ground stays under a picture that goes back to its tile, in ms: its corners are cut
 *  in the same colour. */
const GROUND_MS = 160;
const STAGE = { width: STAGE_W, height: STAGE_H };

const s = styles({
  layer: { fill: true, pointerEvents: 'none', overflow: 'hidden', z: 20 },
  ground: { fill: true, bg: 'bg' },
});

function entryOf({ route }: StackEntry): HomeEntry | null {
  if (route.name === 'movie') {
    return { type: 'movie', item: route.params.item };
  }
  return route.name === 'show' ? { type: 'show', show: route.params.show } : null;
}

const titleOf = ({ course, from, to }: ScreenMove): HomeEntry | null =>
  entryOf(course === 'deeper' ? to : from);

interface PictureProps {
  entry: HomeEntry;
  move: ScreenMove;
  box: AnchorRect;
}

interface GrowthProps extends PictureProps {
  open: boolean;
  /** Whether the layer hides the screen under it, and how long it takes to change its mind. */
  seen: boolean;
  fade: { ms: number; delay?: number };
  ms: number;
}

function Growth({ entry, box, open, seen, fade, ms }: Readonly<GrowthProps>) {
  const client = useClient();
  const { id } = entry.type === 'movie' ? entry.item : entry.show;
  return (
    <GlideView opacity={seen ? 1 : 0} {...fade} easing={ease.out} style={s.layer}>
      <GlideView
        opacity={open ? 1 : 0}
        ms={open ? COVER_MS : ms - GROUND_MS}
        delay={open ? 0 : GROUND_MS}
        easing={open ? ease.out : ease.turn}
        style={s.ground}
      />
      <GrowView
        box={{ ...box, radius: radius.xl }}
        open={open}
        size={STAGE}
        ms={ms}
        easing={ease.turn}
      >
        <Img
          src={entryBackdrop(client, entry, STAGE_W)}
          background={tintGradient(posterColors(id))}
          position="50% 18%"
          fill
          opaque
        />
      </GrowView>
    </GlideView>
  );
}

function Growing(props: Readonly<PictureProps>) {
  const open = usePainted({ ready: true });
  const over = usePainted({ ready: useDrawnKey() === props.move.to.key });
  const gone = useSettledValue(over, REVEAL_MS);
  const fade = { ms: over ? REVEAL_MS : COVER_MS };
  useHeldRemote({ held: !over });
  return gone ? null : (
    <Growth {...props} open={open} seen={open && !over} fade={fade} ms={GROW_MS} />
  );
}

function Shrinking(props: Readonly<PictureProps>) {
  const seen = usePainted({ ready: true });
  const drawn = useDrawnKey() === props.move.to.key;
  const over = seen && drawn;
  useHeldRemote({ held: !over });
  const gone = useSettledValue(over, SHRINK_MS);
  const fade = over ? { ms: COVER_MS, delay: SHRINK_MS - COVER_MS } : { ms: COVER_MS };
  return gone ? null : (
    <Growth {...props} open={!over} seen={seen && !over} fade={fade} ms={SHRINK_MS} />
  );
}

function useCarrier(stage: RefObject<View | null>) {
  const { carry } = useMoveStore();
  const { holder } = useFocusServices();
  const flat = useReducedMotion();
  useEffect(() => {
    if (flat) {
      return undefined;
    }
    return carry((into) => {
      const held = holder.view();
      if (!held) {
        into(null);
        return;
      }
      measureAnchor(stage, (home) =>
        measureAnchor({ current: held }, (rect) => into(boxWithin(rect, home, STAGE_W))),
      );
    });
  }, [carry, holder, stage, flat]);
}

/** The picture of a title that grows out of its tile into the page of the title, and goes back to
 *  it on Back, over the two screens. */
export function TitleGrowth() {
  const stage = useRef<View>(null);
  useCarrier(stage);
  const move = useScreenMove();
  const entry = move && titleOf(move);
  const Way = move?.course === 'deeper' ? Growing : Shrinking;

  return (
    <Box ref={stage} style={s.layer}>
      {move?.box && entry ? (
        <Way key={`${move.from.key} ${move.to.key}`} move={move} entry={entry} box={move.box} />
      ) : null}
    </Box>
  );
}
