import type { UserId } from '@kromatv/client/accounts';
import type { RoomEntry, RoomReaction, RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, ease, GlideView, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { REACTION_GLYPH } from '#app/features/together/room/reaction-glyph';
import { RoomGlass } from '#app/features/together/room/room-glass.component';
import { useRoomChat } from '#app/features/together/room/use-room-chat.hook';

const SHOWN_MS = 2000;
const FADE_MS = 800;
const RISE = 160;
const DISC = 56;
const GLYPH_SIZE = 26;
const LANES = [
  { end: 0, drift: -14 },
  { end: 64, drift: 10 },
  { end: 28, drift: -6 },
] as const;
const [FIRST_LANE] = LANES;

const sDefinition = styles({
  corner: {
    position: 'absolute',
    end: 32,
    bottom: 176,
    w: 160,
    h: RISE + DISC,
    z: 30,
    pointerEvents: 'none',
  },
  float: { position: 'absolute', bottom: 0 },
});

type Phase = 'still' | 'rising' | 'fading';

function useFloating(entries: readonly RoomEntry[], viewer: UserId | null): RoomReaction[] {
  const [settled, setSettled] = useState(() => Math.max(0, ...entries.map(({ id }) => id)));
  const floating = entries.filter(
    (entry): entry is RoomReaction =>
      entry.kind === 'reaction' && entry.id > settled && entry.by.userId !== viewer,
  );
  const oldest = floating[0];
  useEffect(() => {
    if (!oldest) {
      return undefined;
    }
    const timer = setTimeout(() => setSettled(oldest.id), oldest.atMs + SHOWN_MS - Date.now());
    return () => clearTimeout(timer);
  }, [oldest]);
  return floating;
}

function usePhase(): Phase {
  const [phase, setPhase] = useState<Phase>('still');
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPhase('rising'));
    const fade = setTimeout(() => setPhase('fading'), SHOWN_MS - FADE_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(fade);
    };
  }, []);
  return phase;
}

/** The reactions someone other than `viewer` sends, each glyph floating up
 *  from the bottom end of the picture with their name and fading over two
 *  seconds, several at once side by side, whether the controls show or not.
 *  Nothing without a room. */
export function RoomReactionFloat({
  session,
  viewer,
}: Readonly<{ session: RoomSession | null; viewer: UserId | null }>) {
  const s = useStyles(sDefinition);
  const floating = useFloating(useRoomChat(session).entries, viewer);
  if (!session) {
    return null;
  }
  return (
    <Box style={s.corner} accessibilityLiveRegion="polite">
      {floating.map((reaction) => (
        <Float key={reaction.id} reaction={reaction} />
      ))}
    </Box>
  );
}

function Float({ reaction: { id, by, reaction } }: Readonly<{ reaction: RoomReaction }>) {
  const s = useStyles(sDefinition);
  const phase = usePhase();
  const lane = LANES[id % LANES.length] ?? FIRST_LANE;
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
        <Glyph by={by} reaction={reaction} />
      </GlideView>
    </GlideView>
  );
}

function Glyph({ by, reaction }: Readonly<Pick<RoomReaction, 'by' | 'reaction'>>) {
  const t = useT();
  const said = t('together.reacted', {
    name: by.name,
    reaction: t(`together.reactionName.${reaction}`),
  });
  return (
    <Box align="center" gap={6} accessible accessibilityLabel={said}>
      <RoomGlass w={DISC} h={DISC} center radius="circle">
        <Icon name={REACTION_GLYPH[reaction]} size={GLYPH_SIZE} color="white" />
      </RoomGlass>
      <RoomGlass h={20} px={8} center radius="pill">
        <Text variant="meta" color="white">
          {by.name}
        </Text>
      </RoomGlass>
    </Box>
  );
}
