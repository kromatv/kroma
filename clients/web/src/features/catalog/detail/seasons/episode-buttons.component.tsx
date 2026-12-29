import type { MediaItem } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, CONTROL, IconButton, Menu, styles, useEntryDefaults } from '@kromatv/ui/kit';
import { ReportDialog } from '#web/features/catalog/detail/report-dialog.component';
import { useEpisodeEdits } from '#web/features/catalog/detail/seasons/episode-edits.hook';
import { placedName } from '#web/features/catalog/detail/seasons/episode-name';

const s = styles({ quick: { display: 'none', '@md': { display: 'flex' } } });

type Props = Readonly<{ episode: MediaItem; watched: boolean; onToggleWatched: () => void }>;

function EpisodeMore({ episode, watched, onToggleWatched }: Props) {
  const t = useT();
  const edits = useEpisodeEdits(episode);
  const { size } = useEntryDefaults();
  const subjectTitle = placedName(episode);
  const report = () =>
    void ReportDialog.call({ subjectKind: 'episode', subjectId: episode.id, subjectTitle });
  return (
    <Menu.Root label={t('content.moreActions')}>
      <Menu.Trigger icon="dots" variant="glass" diameter={CONTROL[size].height} />
      <Menu.Item icon="check" onSelect={onToggleWatched}>
        {t(watched ? 'content.markUnwatched' : 'content.markWatched')}
      </Menu.Item>
      {edits ? (
        <>
          <Menu.Item icon="pencil" onSelect={edits.info}>
            {t('titleInfo.action')}
          </Menu.Item>
          <Menu.Item icon="photo" onSelect={edits.still}>
            {t('artwork.stillAction')}
          </Menu.Item>
        </>
      ) : null}
      <Menu.Item icon="flag" onSelect={report}>
        {t('report.action')}
      </Menu.Item>
    </Menu.Root>
  );
}

/** What else an episode's row can do: mark it watched with one press where the window has the room,
 * and a menu for the rest, which holds that too. */
export function EpisodeButtons(props: Props) {
  const t = useT();
  const { watched, onToggleWatched } = props;
  return (
    <>
      <Box style={s.quick}>
        <IconButton
          icon="check"
          active={watched}
          pressed={watched}
          label={t(watched ? 'content.markUnwatched' : 'content.markWatched')}
          onPress={onToggleWatched}
        />
      </Box>
      <EpisodeMore {...props} />
    </>
  );
}
