import { apiErrorText, useFetch, useT } from '@kromatv/module-sdk';
import { Box, Dialog, Icon, Row, Spinner, Text } from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import { useTorrentsApi } from './api.hook';
import { FailureNote } from './failure-note.component';
import { PosterFrame } from './poster-frame.component';
import type { DownloadView } from './schemas';
import { TorrentContents } from './torrent-contents.component';
import { useEpisodeNames } from './use-episode-names.hook';

interface ContentsModalProps {
  dl: DownloadView;
}

/** What a queued download holds. Opened with `ContentsModal.call({ dl })`. */
export const ContentsModal = createCallable<ContentsModalProps>(({ call, dl }) => {
  const t = useT();
  const close = () => call.end();
  return (
    <Dialog.Root open title={t('contents.title')} onClose={close} width="md">
      <DownloadHeading dl={dl} />
      <DownloadFiles dl={dl} />
      <Dialog.Footer>
        <Dialog.Actions onCancel={close} cancelLabel={t('common.close')} />
      </Dialog.Footer>
    </Dialog.Root>
  );
});

function DownloadHeading({ dl }: Readonly<ContentsModalProps>) {
  return (
    <Row gap={12} align="center">
      <PosterFrame url={dl.posterUrl}>
        <Icon name="movie" size={16} color="glyphDim" />
      </PosterFrame>
      <Box flex minW={0} gap={2}>
        <Text variant="label" lines={1}>
          {dl.title}
        </Text>
        {dl.releaseTitle === dl.title ? null : (
          <Text variant="meta" color="text/40" lines={2}>
            {dl.releaseTitle}
          </Text>
        )}
      </Box>
    </Row>
  );
}

function DownloadFiles({ dl }: Readonly<ContentsModalProps>) {
  const t = useT();
  const torrents = useTorrentsApi();
  const { data, failed, error } = useFetch(['admin', 'torrents', 'contents', dl.id], () =>
    torrents.contents(dl.id),
  );
  const episodeNames = useEpisodeNames(dl.tmdbId, dl.season);
  return (
    <>
      <FailureNote text={failed ? apiErrorText(error, t('contents.failed')) : null} />
      {data ? (
        <Box mt={4}>
          <TorrentContents analysis={data} episodes={episodeNames} />
        </Box>
      ) : null}
      {data || failed ? null : (
        <Row center gap={8} py={28}>
          <Spinner />
          <Text variant="meta" color="text/45">
            {t('contents.reading')}
          </Text>
        </Row>
      )}
    </>
  );
}
