import { useEffect, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { ReactionFace, type ReactionFaceKind } from '#ui/components/atoms/reaction-face';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { ease } from '#ui/lib/motion/ease';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { backdropBlur } from '#ui/lib/style/css';

/** How long one reaction takes from its pop to the end of its fade, in ms:
 *  drop it from `reactions` then. */
export const REACTION_FLOAT_MS = 2600;

const FADE_MS = 700;
const POP_MS = 420;
const BURST_MS = 1100;
const DRAWN_AT = 56;
const LARGE_FROM = 80;
const RISE = 240;
const WIDTH = 260;
const FOOT = 28;
const HEIGHT = RISE + DRAWN_AT + FOOT;
const SPARK = 24;
const POPPED_FROM = 0.3;
const SPARK_FROM = 0.4;
const LANES = [
  { end: 0, drift: -12 },
  { end: 136, drift: -14 },
  { end: 68, drift: -8 },
  { end: 204, drift: -18 },
] as const;
const [FIRST_LANE] = LANES;
const SPARKS = [
  { x: -34, y: -44 },
  { x: 30, y: -70 },
] as const;

const sDefinition = styles({
  float: { position: 'absolute', bottom: 0 },
  spark: { position: 'absolute' },
  glass: { bg: 'black/58', border: 'tint/12' },
  frost: backdropBlur(12),
});

const NAMES = {
  small: { variant: 'meta', h: 20, px: 8 },
  large: { variant: 'label', h: 32, px: 14 },
} as const;

type Phase = 'still' | 'shown' | 'fading';

/** One reaction on its way up. */
export interface FloatingReaction {
  /** Keeps it apart from the same face sent again, and picks its lane: count up. */
  id: number;
  kind: ReactionFaceKind;
  /** What a screen reader says of it: who sent what. */
  label: string;
  /** Drawn under the face. Leave it out for the viewer's own. */
  name?: string;
}

export interface ReactionFloatProps {
  reactions: readonly FloatingReaction[];
  /** The width of a face in px. The climb and the lanes keep its proportions.
   *  Defaults to 56. */
  size?: number;
  /** The most px it may take from foot to top: the faces get smaller to climb
   *  inside it. Defaults to no limit. */
  maxHeight?: number;
}

function usePhase(): Phase {
  const [phase, setPhase] = useState<Phase>('still');
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPhase('shown'));
    const fade = setTimeout(() => setPhase('fading'), REACTION_FLOAT_MS - FADE_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(fade);
    };
  }, []);
  return phase;
}

/**
 * The reactions people send while they watch together, over the picture: each
 * face pops up at the foot of the box with two small copies bursting off it,
 * floats up with its sender's name and fades, several at once in their own
 * lanes. The box is as tall as the climb and takes no press; put it in a corner.
 *
 * ```tsx
 * <ReactionFloat reactions={[{ id: 1, kind: 'heart', name: 'Ana', label: 'Ana reacted: Love' }]} />
 * ```
 */
export function ReactionFloat({
  reactions,
  size = DRAWN_AT,
  maxHeight = Number.POSITIVE_INFINITY,
}: Readonly<ReactionFloatProps>) {
  const scale = Math.min(size / DRAWN_AT, maxHeight / HEIGHT);
  return (
    <Box
      w={WIDTH * scale}
      h={HEIGHT * scale}
      style={{ pointerEvents: 'none' }}
      accessibilityLiveRegion="polite"
    >
      {reactions.map((reaction) => (
        <Float key={reaction.id} reaction={reaction} scale={scale} />
      ))}
    </Box>
  );
}

interface FloatProps {
  reaction: FloatingReaction;
  scale: number;
}

function Float({ reaction, scale }: Readonly<FloatProps>) {
  const s = useStyles(sDefinition);
  const phase = usePhase();
  const lane = LANES[reaction.id % LANES.length] ?? FIRST_LANE;
  const moving = phase !== 'still';
  return (
    <GlideView
      x={moving ? lane.drift * scale : 0}
      y={moving ? -RISE * scale : 0}
      ms={REACTION_FLOAT_MS}
      easing={ease.out}
      style={[s.float, { end: lane.end * scale }]}
    >
      <GlideView opacity={phase === 'fading' ? 0 : 1} ms={FADE_MS} easing={ease.out}>
        <Box align="center" gap={6} accessible accessibilityLabel={reaction.label}>
          <Face kind={reaction.kind} scale={scale} phase={phase} />
          {reaction.name ? <Name name={reaction.name} scale={scale} /> : null}
        </Box>
      </GlideView>
    </GlideView>
  );
}

interface FaceProps {
  kind: ReactionFaceKind;
  scale: number;
  phase: Phase;
}

function Face({ kind, scale, phase }: Readonly<FaceProps>) {
  const size = DRAWN_AT * scale;
  return (
    <Box w={size} h={size}>
      {SPARKS.map((to) => (
        <Spark key={to.y} kind={kind} to={to} scale={scale} phase={phase} />
      ))}
      <GlideView scale={phase === 'still' ? POPPED_FROM : 1} ms={POP_MS} easing={ease.spring}>
        <ReactionFace kind={kind} size={size} />
      </GlideView>
    </Box>
  );
}

function Spark({ kind, to, scale, phase }: Readonly<FaceProps & { to: (typeof SPARKS)[number] }>) {
  const s = useStyles(sDefinition);
  const out = phase !== 'still';
  const at = ((DRAWN_AT - SPARK) / 2) * scale;
  return (
    <GlideView
      x={out ? to.x * scale : 0}
      y={out ? to.y * scale : 0}
      scale={out ? 1 : SPARK_FROM}
      opacity={out ? 0 : 1}
      ms={BURST_MS}
      easing={ease.out}
      style={[s.spark, { top: at, start: at }]}
    >
      <ReactionFace kind={kind} size={SPARK * scale} />
    </GlideView>
  );
}

function Name({ name, scale }: Readonly<{ name: string; scale: number }>) {
  const s = useStyles(sDefinition);
  const { variant, h, px } = DRAWN_AT * scale < LARGE_FROM ? NAMES.small : NAMES.large;
  return (
    <Box h={h} px={px} center radius="pill" style={[s.glass, s.frost]}>
      <Text variant={variant} color="white">
        {name}
      </Text>
    </Box>
  );
}
