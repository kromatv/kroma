import type { MediaItem, UpNext } from '@kromatv/client/media';
import { playLabel } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { showPlayLabel } from '#tv/features/catalog/detail/show-lines';
import { usePlayTitle } from '#tv/features/catalog/full-item';
import type { TitleAction } from '#tv/features/catalog/title-action';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useUpNext } from '#tv/features/catalog/use-title-targets.hook';

/** The first row of the title menu. A series plays the episode the server says
 * it continues with, named once the answer lands. */
export function useTitlePlay(title: HeldTitle): TitleAction {
  const t = useT();
  const nav = useNav();
  const { playback } = useClient();
  const playTitle = usePlayTitle();
  const upNext = useUpNext(title.kind === 'show' ? title.item.id : null);
  const row = { id: 'play', icon: 'player-play-filled' } as const;
  const play = (item: MediaItem) => nav.go('player', { item });

  if (title.kind === 'movie') {
    return { ...row, label: t('player.play'), run: () => playTitle(title.item) };
  }
  if (title.kind === 'show') {
    const start = (next: UpNext | null) => (next ? play(next.item) : undefined);
    const ask = () => void playback.upNext(title.item.id).then(start, () => undefined);
    return {
      ...row,
      label: showPlayLabel(t, upNext),
      run: () => (upNext ? start(upNext) : ask()),
    };
  }
  if (title.kind === 'episode') {
    const label = playLabel(t, { item: title.item, resume: false });
    return { ...row, label, run: () => playTitle(title.item) };
  }
  return {
    ...row,
    label: playLabel(t, { item: title.item, resume: true }),
    run: () => play(title.item),
  };
}
