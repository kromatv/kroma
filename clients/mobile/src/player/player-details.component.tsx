import type { MediaItem } from '@kromatv/client/media';
import { Box, styles } from '@kromatv/ui/kit';
import type { ComponentProps, ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { ExpandableText } from '#mobile/components/ui';
import { spacing } from '#mobile/lib/theme';
import { PlayerHeadline } from './player-headline.component';
import { PlayerRelated } from './player-related.component';
import { PlayerSettingsCard } from './player-settings-card.component';
import { PlayerTitleActions } from './player-title-actions.component';
import { RoomInstead } from './room/room-chrome.component';

type PlayerDetailsProps = Readonly<
  ComponentProps<typeof PlayerTitleActions> &
    ComponentProps<typeof PlayerRelated> &
    ComponentProps<typeof PlayerSettingsCard> & { item: MediaItem; scene?: ReactNode }
>;

/** What stands under the picture of an upright phone: the title, who is on screen
 * (`scene`), its settings and what to watch after. The panel of a room takes its place while open. */
export function PlayerDetails({
  item,
  scene,
  online,
  onLeave,
  next,
  similar,
  onPlay,
  ...settings
}: PlayerDetailsProps) {
  const overview = item.metadata?.overview;
  return (
    <RoomInstead title={item.title}>
      <ScrollView
        style={s.body}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.content}
      >
        <Box style={s.information}>
          <PlayerHeadline item={item} />
          {scene}
          <PlayerTitleActions item={item} online={online} onLeave={onLeave} />
          {overview ? <ExpandableText lines={3}>{overview}</ExpandableText> : null}
          <PlayerSettingsCard {...settings} />
        </Box>
        <PlayerRelated next={next} similar={similar} onPlay={onPlay} />
      </ScrollView>
    </RoomInstead>
  );
}

const s = styles({
  body: { flex: true },
  content: { pt: spacing.sm, pb: spacing.xl, gap: spacing.lg },
  information: { px: spacing.md, gap: spacing.lg },
});
