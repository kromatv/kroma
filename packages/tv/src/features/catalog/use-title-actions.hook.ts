import type { ItemId, MediaCard } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { useContinue } from '#tv/shared/providers/continue';
import type { TitleAction } from '#tv/features/catalog/title-action';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useTitleMarks } from '#tv/features/catalog/use-title-marks.hook';
import { useTitlePlay } from '#tv/features/catalog/use-title-play.hook';
import { useOpenShow } from '#tv/features/catalog/use-title-targets.hook';

function usePageRow(): (item: MediaCard) => TitleAction[] {
  const t = useT();
  const nav = useNav();
  const openShow = useOpenShow();
  return (item) => {
    const { showId } = item;
    if (showId) {
      const run = () => openShow(showId);
      return [{ id: 'series', icon: 'device-tv', label: t('content.openShow'), run }];
    }
    if (item.kind === 'movie') {
      const run = () => nav.go('movie', { item });
      return [{ id: 'info', icon: 'info-circle', label: t('content.moreInfo'), run }];
    }
    return [];
  };
}

function useForgetRow(): (item: { id: ItemId }) => TitleAction {
  const t = useT();
  const { playback } = useClient();
  const { refresh } = useContinue();
  return ({ id }) => ({
    id: 'forget',
    icon: 'x',
    label: t('content.removeFromContinue'),
    run: () =>
      void playback
        .forget(id)
        .then(refresh)
        .catch(() => undefined),
  });
}

/** What the title menu offers for a title: play first and report last, on
 * every title. An episode also opens its series, and a Continue watching tile
 * can leave the rail. */
export function useTitleActions(title: HeldTitle): TitleAction[] {
  const play = useTitlePlay(title);
  const { list, watched, refuse, report } = useTitleMarks(title);
  const pageRow = usePageRow();
  const forgetRow = useForgetRow();

  if (title.kind === 'episode') {
    return [play, ...pageRow(title.item), watched, report];
  }
  if (title.kind === 'resume') {
    return [play, ...pageRow(title.item), forgetRow(title.item), report];
  }
  return [play, list, watched, refuse, report];
}
