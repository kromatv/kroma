import type { Show, UpNext } from '@kromatv/client/media';
import { type ActionEntry, playLabel } from '@kromatv/core';
import { Button, type IconName } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { MoreActions } from '#mobile/components/more-actions.component';
import { PlayRow } from '#mobile/components/play-row.component';
import { MyListRound, RateRound, RoundRow } from '#mobile/components/secondary-actions.component';
import { TrailerButton } from '#mobile/components/trailer-button.component';
import { useT } from '#mobile/lib/i18n';
import { usePlay } from '#mobile/lib/play.hook';
import { reportRoute } from '#mobile/lib/report-route';
import { useSharePage } from '#mobile/lib/share-page.hook';

type ShowActionsProps = Readonly<{
  show: Show;
  title: string;
  upNext: UpNext | null | undefined;
  modules: ActionEntry<IconName>[];
}>;

function PlayNext({ upNext, title }: Readonly<{ upNext: UpNext; title: string }>) {
  const t = useT();
  const { play } = usePlay();
  return (
    <PlayRow item={upNext.item} title={title}>
      <Button
        icon="player-play-filled"
        label={playLabel(t, upNext)}
        onPress={() => void play(upNext.item.id)}
      />
    </PlayRow>
  );
}

/** What a series page does: play the next episode when there is one, then its
 *  rounds, the last one holding its link, the report and what the modules add. */
export function ShowActions({ show, title, upNext, modules }: ShowActionsProps) {
  const t = useT();
  const router = useRouter();
  const sharePage = useSharePage();
  const share = {
    key: 'share',
    icon: 'share',
    label: t('common.share'),
    onSelect: () => sharePage(`/shows/${show.id}`),
  } as const;
  const report = {
    key: 'report',
    icon: 'flag',
    label: t('report.action'),
    onSelect: () => router.push(reportRoute('show', show.id, title)),
  } as const;

  return (
    <>
      {upNext ? <PlayNext upNext={upNext} title={title} /> : null}
      <RoundRow>
        <MyListRound id={show.id} />
        <RateRound id={show.id} />
        <TrailerButton shape="round" kind="tv" tmdbId={show.metadata?.tmdbId} title={title} />
        <MoreActions title={title} entries={[share, report, ...modules]} />
      </RoundRow>
    </>
  );
}
