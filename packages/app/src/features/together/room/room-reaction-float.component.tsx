import type { UserId } from '@kromatv/client/accounts';
import type { RoomEntry, RoomReaction, RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, ease, GlideView, ReactionFace, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { RoomGlass } from '#app/features/together/room/room-glass.component';
import { useRoomChat } from '#app/features/together/room/use-room-chat.hook';

const SHOWN_MS = 2600;
const FADE_MS = 700;
const POP_MS = 420;
const BURST_MS = 1100;
const RISE = 240;
const FACE = 56;
const SPARK = 24;
const SPARK_AT = (FACE - SPARK) / 2;
const POPPED_FROM = 0.3;
const SPARK_FROM = 0.4;
const MOST = 8;
const LANES = [
  { end: 0, drift: -22 },
  { end: 124, drift: 16 },
  { end: 62, drift: -12 },
  { end: 186, drift: 20 },
] as const;
const [FIRST_LANE] = LANES;
const SPARKS = [
  { x: -34, y: -44 },
  { x: 30, y: -70 },
] as const;

const sDefinition = styles({
  corner: {
    position: 'absolute',
    end: 32,
    bottom: 176,
    w: 260,
    h: RISE + FACE + 28,
    z: 30,
    pointerEvents: 'none',
  },
  float: { position: 'absolute', bottom: 0 },
  face: { w: FACE, h: FACE },
  spark: { position: 'absolute', top: SPARK_AT, start: SPARK_AT },
});

type Phase = 'still' | 'shown' | 'fading';

function useFloating(entries: readonly RoomEntry[]): RoomReaction[] {
  const [settled, setSettled] = useState(() => Math.max(0, ...entries.map(({ id }) => id)));
  const floating = entries.filter(
    (entry): entry is RoomReaction => entry.kind === 'reaction' && entry.id > settled,
  );
  const oldest = floating[0];
  useEffect(() => {
    if (!oldest) {
      return undefined;
    }
    const timer = setTimeout(() => setSettled(oldest.id), oldest.atMs + SHOWN_MS - Date.now());
    return () => clearTimeout(timer);
  }, [oldest]);
  return floating.slice(-MOST);
}

function usePhase(): Phase {
  const [phase, setPhase] = useState<Phase>('still');
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPhase('shown'));
    const fade = setTimeout(() => setPhase('fading'), SHOWN_MS - FADE_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(fade);
    };
  }, []);
  return phase;
}

/** The reactions sent in a room, the viewer's own as soon as they pick one:
 *  each face pops up from the bottom end of the picture with two small copies
 *  bursting off it, floats up with the sender's name and fades, several at
 *  once in their own lanes, whether the controls show or not. The viewer's
 *  own float with no name. Nothing without a room. */
export function RoomReactionFloat({
  session,
  viewer,
}: Readonly<{ session: RoomSession | null; viewer: UserId | null }>) {
  const s = useStyles(sDefinition);
  const floating = useFloating(useRoomChat(session).entries);
  if (!session) {
    return null;
  }
  return (
    <Box style={s.corner} accessibilityLiveRegion="polite">
      {floating.map((reaction) => (
        <Float key={reaction.id} reaction={reaction} mine={reaction.by.userId === viewer} />
      ))}
    </Box>
  );
}

function Float({ reaction, mine }: Readonly<{ reaction: RoomReaction; mine: boolean }>) {
  const s = useStyles(sDefinition);
  const phase = usePhase();
  const lane = LANES[reaction.id % LANES.length] ?? FIRST_LANE;
  const moving = phase !== 'still';
  return (
    <GlideView
      x={moving ? lane.drift : 0}
      y={moving ? -RISE : 0}
      ms={SHOWN_MS}
      easing={ease.out}
      style={[s.float, { end: lane.end }]}
    >
      <GlideView opacity={phase === 'fading' ? 0 : 1} ms={FADE_MS} easing={ease.out}>
        <Said reaction={reaction} mine={mine} phase={phase} />
      </GlideView>
    </GlideView>
  );
}

interface SaidProps {
  reaction: RoomReaction;
  mine: boolean;
  phase: Phase;
}

function Said({ reaction: { by, reaction }, mine, phase }: Readonly<SaidProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const said = t('together.reacted', {
    name: by.name,
    reaction: t(`together.reactionName.${reaction}`),
  });
  return (
    <Box align="center" gap={6} accessible accessibilityLabel={said}>
      <Box style={s.face}>
        {SPARKS.map((to) => (
          <Spark key={to.y} kind={reaction} to={to} phase={phase} />
        ))}
        <GlideView scale={phase === 'still' ? POPPED_FROM : 1} ms={POP_MS} easing={ease.spring}>
          <ReactionFace kind={reaction} size={FACE} />
        </GlideView>
      </Box>
      {mine ? null : (
        <RoomGlass h={20} px={8} center radius="pill">
          <Text variant="meta" color="white">
            {by.name}
          </Text>
        </RoomGlass>
      )}
    </Box>
  );
}

interface SparkProps {
  kind: RoomReaction['reaction'];
  to: (typeof SPARKS)[number];
  phase: Phase;
}

function Spark({ kind, to, phase }: Readonly<SparkProps>) {
  const s = useStyles(sDefinition);
  const out = phase !== 'still';
  return (
    <GlideView
      x={out ? to.x : 0}
      y={out ? to.y : 0}
      scale={out ? 1 : SPARK_FROM}
      opacity={out ? 0 : 1}
      ms={BURST_MS}
      easing={ease.out}
      style={s.spark}
    >
      <ReactionFace kind={kind} size={SPARK} />
    </GlideView>
  );
}
