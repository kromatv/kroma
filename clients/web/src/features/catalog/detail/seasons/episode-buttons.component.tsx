import type { MediaItem } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { IconButton } from '@kromatv/ui/kit';
import { EpisodeEditButtons } from '#web/features/catalog/detail/episode-edit-buttons.component';
import { ReportDialog } from '#web/features/catalog/detail/report-dialog.component';
import { placedName } from '#web/features/catalog/detail/seasons/episode-name';

/** What else an episode's row can do: edit it, report a problem with it, and
 * mark it watched. */
export function EpisodeButtons({
  episode,
  watched,
  onToggleWatched,
}: Readonly<{ episode: MediaItem; watched: boolean; onToggleWatched: () => void }>) {
  const t = useT();
  const subjectTitle = placedName(episode);
  const report = () =>
    void ReportDialog.call({ subjectKind: 'episode', subjectId: episode.id, subjectTitle });
  return (
    <>
      <EpisodeEditButtons episode={episode} title={subjectTitle} />
      <IconButton icon="flag" label={t('report.action')} onPress={report} />
      <IconButton
        icon="check"
        active={watched}
        pressed={watched}
        label={t(watched ? 'content.markUnwatched' : 'content.markWatched')}
        onPress={onToggleWatched}
      />
    </>
  );
}
