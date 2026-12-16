import { User } from '@kromatv/client/accounts';
import { MonitoredSummary } from '@kromatv/client/monitoring';
import {
  LedgerEpisode,
  type LedgerSeason,
  type RequestKind,
  RequestLedgerView,
} from '@kromatv/client/requests';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent } from '@testing-library/react';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { MonitoringDetailScreen } from '#admin/features/monitoring/monitoring-detail.component';

const KEYBOARD = { entry: { physicalKeyboard: true } };

/** The input host the monitoring page renders in. */
export const detailHost = createInputTestHost();

/** Presses `element`, past the guard against a second press in one frame. */
export function press(element: Element) {
  detailHost.clearPressGuard();
  fireEvent.click(element);
}

/** An admin who may manage the library. */
export const MANAGER = User.parse({
  id: 'u0',
  email: 'owner@example.test',
  username: 'maxime',
  permissions: ['library.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

/** Shogun's first season: ten episodes, none followed, none on disk, unless
 *  `fields` says otherwise. */
export function seasonOne(fields: Partial<LedgerSeason> = {}): LedgerSeason {
  return {
    season: 1,
    name: 'Season 1',
    airDate: '2024-02-27',
    episodeCount: 10,
    requested: 0,
    onDisk: 0,
    ...fields,
  };
}

/** Shogun as TMDB lists it, with one season, unless `fields` says otherwise. */
export function showLedger(fields: Partial<RequestLedgerView> = {}): RequestLedgerView {
  return RequestLedgerView.parse({
    kind: 'show',
    tmdbId: 126308,
    title: 'Shogun',
    year: 2024,
    today: '2026-12-11',
    coverage: { seasons: null, episodes: null },
    posterUrl: null,
    backdropUrl: null,
    overview: 'A shipwrecked sailor lands in feudal Japan.',
    seasons: [seasonOne()],
    localId: null,
    onDisk: false,
    airDate: '2024-02-27',
    ...fields,
  });
}

/** Dune as TMDB lists it, held in the library. */
export const FILM_LEDGER = showLedger({
  kind: 'movie',
  tmdbId: 438631,
  title: 'Dune',
  year: 2021,
  overview: null,
  seasons: [],
  localId: 'm-1',
  onDisk: true,
  airDate: '2021-10-22',
});

/** How the library follows Shogun: every episode, three still missing,
 *  unless `fields` says otherwise. */
export function followedShow(fields: Partial<Record<keyof MonitoredSummary, unknown>> = {}) {
  return MonitoredSummary.parse({
    kind: 'show',
    tmdbId: 126308,
    title: 'Shogun',
    year: 2024,
    posterUrl: null,
    seasons: [1],
    monitorNewSeasons: true,
    minAvailability: 'released',
    addedBy: null,
    addedAt: 0,
    updatedAt: 0,
    originalLanguage: null,
    airStatus: 'Returning Series',
    monitored: 10,
    available: 7,
    missing: 3,
    grabbed: 0,
    ...fields,
  });
}

/** The first episode of Shogun's first season, followed and not on disk,
 *  unless `fields` says otherwise. */
export function episode(fields: Partial<Record<keyof LedgerEpisode, unknown>> = {}) {
  return LedgerEpisode.parse({
    season: 1,
    episode: 1,
    name: 'Anjin',
    overview: null,
    airDate: '2024-02-27',
    stillUrl: null,
    rating: null,
    onDisk: false,
    wantedId: 'w-1',
    wantedStatus: 'wanted',
    heldByRequest: false,
    itemId: null,
    video: null,
    durationMs: null,
    ...fields,
  });
}

interface Opening {
  kind?: RequestKind;
  ledger?: RequestLedgerView;
  monitored?: MonitoredSummary[];
  answers?: Readonly<Record<string, unknown>>;
}

/** A title's monitoring page, its server answering with `ledger`, `monitored`
 *  and `answers`; it hands back every request the page made. */
export function openDetail({
  kind = 'show',
  ledger = showLedger(),
  monitored = [],
  answers = {},
}: Opening = {}) {
  const heard: string[] = [];
  const route = `/monitoring/${kind}/${ledger.tmdbId}`;
  const client = answeringClient(
    { 'GET /monitoring': monitored, [`GET ${route}/ledger`]: ledger, ...answers },
    heard,
  );
  detailHost.render(
    <ConsoleStage client={client} user={MANAGER}>
      <KitProvider config={KEYBOARD}>
        <ConfirmHost>
          <MonitoringDetailScreen kind={kind} tmdbId={ledger.tmdbId} />
        </ConfirmHost>
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}
