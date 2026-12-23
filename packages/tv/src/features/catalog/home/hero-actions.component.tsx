import type { MediaCard } from '@kromatv/client/media';
import type { HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Button, FocusRegion, styles, useStyles } from '@kromatv/ui/kit';
import type { HeroKeys } from '#tv/features/catalog/home/use-hero-keys.hook';

interface HeroActionsProps {
  entry: HomeEntry;
  keys: HeroKeys;
  onPlay: (film: MediaCard) => void;
  onSelectEntry: (entry: HomeEntry) => void;
}

/** What the hero offers: a film to play or to read about, a series to open.
 * The first button is where the home screen starts, and stays the same one from
 * an entry to the next, so the focus on it holds. */
export function HeroActions({ entry, keys, onPlay, onSelectEntry }: Readonly<HeroActionsProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const film = entry.type === 'movie' ? entry.item : null;
  const moreInfo = { label: t('content.moreInfo'), onPress: () => onSelectEntry(entry) };
  const first = film
    ? { label: t('content.play'), onPress: () => onPlay(film), icon: 'player-play-filled' as const }
    : moreInfo;
  return (
    <FocusRegion style={s.row} onKey={keys.onKey}>
      <Button
        size="tv"
        autoFocus
        focusHandle={keys.primary}
        {...first}
        {...keys.holds('primary')}
      />
      {film ? (
        <Button
          size="tv"
          variant="outline"
          style={s.moreInfo}
          {...moreInfo}
          {...keys.holds('secondary')}
        />
      ) : null}
    </FocusRegion>
  );
}

const sDefinition = styles({
  row: { row: true, gap: 18 },
  moreInfo: { px: 34 },
});
