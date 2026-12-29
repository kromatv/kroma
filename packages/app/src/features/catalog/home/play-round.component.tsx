import { entryTitle, type HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { IconButton } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

/** A film's Play as a round button, named after it. Nothing for a show, which has no one thing to play. */
export function PlayRound({ entry }: Readonly<{ entry: HomeEntry }>) {
  const t = useT();
  const { PlayLink, PlayPress } = useAppPlatform();
  if (entry.type === 'show') {
    return null;
  }
  const { id } = entry.item;
  return (
    <PlayPress>
      {(play) => (
        <IconButton
          icon="player-play-filled"
          variant="glass"
          label={`${t('player.play')}, ${entryTitle(entry)}`}
          onPress={() => play(id)}
          asChild
        >
          <PlayLink id={id} />
        </IconButton>
      )}
    </PlayPress>
  );
}
