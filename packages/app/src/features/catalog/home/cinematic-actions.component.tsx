import { entryId, type HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import {
  type ListFaceProps,
  ListToggle,
  PlayButton,
  TitleButton,
} from './billboard-actions.component';

const sDefinition = styles({ actions: { row: true, wrap: true, gap: 12 } });

function ListIcon({ mark: { inList, toggle } }: Readonly<ListFaceProps>) {
  const t = useT();

  return (
    <IconButton
      variant="glass"
      icon={inList ? 'bookmark-filled' : 'bookmark'}
      label={inList ? t('content.removeFromList') : t('content.addToList')}
      pressed={inList}
      active={inList}
      onPress={toggle}
    />
  );
}

/** A film's Play, or Resume once `progress` says it started, its page's More info, and My List. */
export function CinematicActions({
  entry,
  progress,
}: Readonly<{ entry: HomeEntry; progress: number | null }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const film = entry.type === 'movie';

  return (
    <Box style={s.actions}>
      {film ? (
        <PlayButton entry={entry} label={progress ? t('player.resume') : t('player.play')} />
      ) : null}
      <TitleButton
        entry={entry}
        icon="info-circle"
        label={t('content.moreInfo')}
        variant={film ? 'glass' : 'primary'}
      />
      <ListToggle id={entryId(entry)} Face={ListIcon} />
    </Box>
  );
}
