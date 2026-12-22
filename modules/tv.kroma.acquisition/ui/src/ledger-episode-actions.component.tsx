import type { LedgerEpisode } from '@kromatv/client/requests';
import { Table, useAdminHost, useT } from '@kromatv/module-sdk';
import { useNavigate } from '@tanstack/react-router';
import type { EpisodeState } from './request-ledger-state';

interface FileActionsProps {
  itemId: string;
  title: string;
  showId: string | null;
}

function FileActions({ itemId, title, showId }: Readonly<FileActionsProps>) {
  const t = useT();
  const navigate = useNavigate();
  const { openMediaInfo } = useAdminHost();
  return (
    <>
      <Table.Action
        tone="info"
        icon="info-circle"
        label={t('mediaInfo.title')}
        onPress={() => openMediaInfo?.(itemId, title)}
      />
      {showId ? (
        <Table.Action
          tone="success"
          icon="external-link"
          label={t('requests.openEpisodePage')}
          onPress={() => void navigate({ to: '/shows/$id', params: { id: showId } })}
        />
      ) : null}
    </>
  );
}

/** What can be done with one episode: read its file's details, open the show
 *  the library holds, and search for it. Nothing searches before it airs. */
export function LedgerEpisodeActions({
  episode,
  state,
  showId,
  onSearch,
}: Readonly<{
  episode: LedgerEpisode;
  state: EpisodeState;
  showId: string | null;
  onSearch: () => void;
}>) {
  const t = useT();
  const held = state === 'onDisk';
  return (
    <>
      {episode.itemId ? (
        <FileActions itemId={episode.itemId} title={episode.name ?? ''} showId={showId} />
      ) : null}
      {state === 'unaired' ? null : (
        <Table.Action
          tone={held ? 'hdr' : 'accent'}
          icon="search"
          label={t(held ? 'requests.searchBetter' : 'requests.searchThisEpisode')}
          onPress={onSearch}
        />
      )}
    </>
  );
}
