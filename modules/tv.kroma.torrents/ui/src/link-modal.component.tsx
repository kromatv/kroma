import { useAsyncAction, useT } from '@kromatv/module-sdk';
import { Box, Dialog, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { useTorrentsApi } from './api.hook';
import { CandidateList } from './candidate-list.component';
import { CandidateSearch } from './candidate-search.component';
import { FailureNote } from './failure-note.component';
import { type LinkNumbers, linkBody } from './link-body';
import { LinkNumbersFields } from './link-numbers-fields.component';
import type { DownloadView, MatchCandidatesView, MatchCandidateView } from './schemas';
import { useLinkCandidates } from './use-link-candidates.hook';

interface LinkModalProps {
  dl: DownloadView;
}

/** The picker that says which title a download is really for. Opened with
 *  `LinkModal.call({ dl })`; resolves `true` once a title is pinned, so the
 *  caller can refetch. */
export const LinkModal = createCallable<LinkModalProps, boolean>(({ call, dl }) => {
  const t = useT();
  const { numbers, renumber, busy, error, pin } = useTitlePin(dl, () => call.end(true));
  const { found, words, setWords, searching, search } = useLinkCandidates(dl.id);
  const cancel = () => call.end(false);

  return (
    <Dialog.Root open title={t('downloads.linkTitle')} onClose={cancel} width="md">
      <Text variant="meta" color="text/60">
        {dl.releaseTitle}
      </Text>
      <CandidateSearch
        words={words}
        onWordsChange={setWords}
        searching={searching}
        onSearch={search}
      />
      {dl.kind === 'movie' ? null : (
        <LinkNumbersFields kind={dl.kind} numbers={numbers} onChange={renumber} />
      )}
      <FailureNote text={error} />
      <TitlesFound found={found} searching={searching} busy={busy} onPick={pin} />
      <Dialog.Footer>
        <Dialog.Actions onCancel={cancel} cancelLabel={t('common.cancel')} />
      </Dialog.Footer>
    </Dialog.Root>
  );
});

interface TitlesFoundProps {
  found: MatchCandidatesView | null;
  searching: boolean;
  busy: boolean;
  onPick: (candidate: MatchCandidateView) => void;
}

function TitlesFound({ found, ...list }: Readonly<TitlesFoundProps>) {
  return (
    <Box mt={4}>
      <CandidateList
        {...list}
        candidates={found?.results ?? []}
        currentTmdbId={found?.currentTmdbId}
        maxH={340}
      />
    </Box>
  );
}

function numbersSaidBy({ season, episodes }: DownloadView): LinkNumbers {
  return { season: season ?? 1, episode: episodes?.[0] ?? 1 };
}

function useTitlePin(dl: DownloadView, onPinned: () => void) {
  const t = useT();
  const torrents = useTorrentsApi();
  const { busy, error, run } = useAsyncAction();
  const [numbers, setNumbers] = useState(() => numbersSaidBy(dl));

  const renumber = (patch: Partial<LinkNumbers>) => setNumbers((now) => ({ ...now, ...patch }));

  const pin = (candidate: MatchCandidateView) => {
    void run(
      async () => {
        await torrents.link(dl.id, linkBody(dl.kind, candidate, numbers));
        onPinned();
      },
      () => t('downloads.linkFailed'),
    );
  };

  return { numbers, renumber, busy, error, pin };
}
