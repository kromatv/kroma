import type { LedgerEpisode, RequestLedgerView, SearchScope } from '@kromatv/client/requests';
import { useT } from '@kromatv/module-sdk';
import { Box, Button, Checkbox, Divider, Row, Skeleton, Surface } from '@kromatv/ui/kit';
import { type CoverageDraft, covers, toggleEpisode } from './coverage-draft';
import { EmptyNote } from './empty-note.component';
import { LedgerEpisodeActions } from './ledger-episode-actions.component';
import { LedgerEpisodeRow } from './ledger-episode-row.component';
import { LedgerFailed } from './ledger-failed.component';
import { episodeNumber, episodeState } from './request-ledger-state';
import { CoveragePicker, SeasonPicker } from './season-picker.component';
import type { RequestCatalog } from './use-request-catalog.hook';

interface LedgerProps {
  catalog: RequestCatalog;
  ledger: RequestLedgerView;
  draft: CoverageDraft | null;
  onDraft: (next: CoverageDraft) => void;
  onSearch: (scope: SearchScope) => void;
}

function SeasonStrip({ catalog, ledger, onSearch }: Readonly<LedgerProps>) {
  const t = useT();
  const { season, openSeason } = catalog;
  return (
    <Row wrap between gap={10} align="center">
      <Box flex minW={160}>
        <SeasonPicker seasons={ledger.seasons} season={season} onSeason={openSeason} />
      </Box>
      {season === null ? null : (
        <Button
          variant="ghost"
          size="sm"
          icon="search"
          label={t('requests.searchThisSeason', { number: season })}
          onPress={() => onSearch({ scope: 'season', season })}
        />
      )}
    </Row>
  );
}

function EpisodeTick({
  episode,
  catalog,
  draft,
  onDraft,
}: Readonly<
  Pick<LedgerProps, 'catalog' | 'onDraft'> & { episode: LedgerEpisode; draft: CoverageDraft }
>) {
  return (
    <Checkbox
      checked={covers(draft, episode.season, episode.episode)}
      onCheckedChange={() => onDraft(toggleEpisode(draft, episode, catalog.episodes ?? []))}
      label={`${episodeNumber(episode)} ${episode.name ?? ''}`.trim()}
    />
  );
}

function EpisodeLine({ episode, ...props }: Readonly<LedgerProps & { episode: LedgerEpisode }>) {
  const { catalog, ledger, draft, onSearch } = props;
  const state = episodeState(episode, ledger.today);
  const scope = { scope: 'episode', season: episode.season, episode: episode.episode } as const;
  return (
    <LedgerEpisodeRow
      requestId={catalog.requestId}
      episode={episode}
      state={state}
      leading={draft ? <EpisodeTick {...props} episode={episode} draft={draft} /> : null}
      trailing={
        draft ? null : (
          <LedgerEpisodeActions
            episode={episode}
            state={state}
            showId={ledger.localId}
            onSearch={() => onSearch(scope)}
          />
        )
      }
    />
  );
}

function SeasonEpisodes(props: Readonly<LedgerProps>) {
  const t = useT();
  const { episodes, episodesFailure } = props.catalog;
  if (episodes === null) {
    return episodesFailure ? (
      <LedgerFailed error={episodesFailure} />
    ) : (
      <Skeleton w="100%" h={180} radius="xl" />
    );
  }
  if (episodes.length === 0) {
    return <EmptyNote icon="inbox" title={t('requests.ledgerEmpty')} />;
  }
  return (
    <Surface elevated radius="xl" pad="none" overflow="hidden">
      {episodes.map((episode, index) => (
        <Box key={`${episode.season}-${episode.episode}`}>
          {index > 0 ? <Divider color="tint/5" /> : null}
          <EpisodeLine {...props} episode={episode} />
        </Box>
      ))}
    </Surface>
  );
}

/** A requested show as TMDB lists it: its seasons, and the episodes of the open
 *  one with where each stands. While `draft` is set the same rows pick what the
 *  request covers. */
export function RequestLedger(props: Readonly<LedgerProps>) {
  const t = useT();
  const { catalog, ledger, draft, onDraft } = props;
  if (ledger.seasons.length === 0) {
    return (
      <EmptyNote
        icon="inbox"
        title={t('requests.ledgerEmpty')}
        hint={t('requests.ledgerEmptyHint')}
      />
    );
  }
  return (
    <Box gap={14}>
      {draft ? (
        <CoveragePicker
          seasons={ledger.seasons}
          season={catalog.season}
          episodes={catalog.episodes}
          draft={draft}
          onChange={onDraft}
        />
      ) : (
        <SeasonStrip {...props} />
      )}
      <SeasonEpisodes {...props} />
    </Box>
  );
}
