import type { LedgerEpisode } from '@kromatv/client/requests';
import { windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  episode,
  followedShow,
  openDetail,
  press,
  seasonOne,
  showLedger,
} from '#admin/features/monitoring/monitoring.fixture';

const SEASON = 'GET /monitoring/show/126308/ledger/1';

const EPISODES = 'PUT /monitoring/show/126308/episodes';

const FOLLOWED = [followedShow()];

const ANJIN = episode();

const UNTITLED = episode({
  episode: 2,
  name: null,
  airDate: null,
  stillUrl: '/t/p/original/still.jpg',
  wantedId: null,
  wantedStatus: null,
});

const HELD = episode({ episode: 3, name: 'Lord of Ajiro', heldByRequest: true, onDisk: true });

function listing(episodes: readonly LedgerEpisode[], followed = FOLLOWED) {
  openDetail({
    monitored: followed,
    answers: {
      [SEASON]: { season: 1, episodes },
      [EPISODES]: followedShow(),
    },
  });
}

function followingAll() {
  openDetail({
    monitored: FOLLOWED,
    ledger: showLedger({ seasons: [seasonOne({ requested: 10, onDisk: 10 })] }),
    answers: { [EPISODES]: followedShow() },
  });
}

describe('the seasons of a followed show', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('lists the episodes of the season it opens', async () => {
    listing([ANJIN, UNTITLED, HELD]);

    expect(await screen.findByText('Anjin')).toBeTruthy();
    expect(screen.getByText('Untitled')).toBeTruthy();
    expect(screen.getByText('Date to come')).toBeTruthy();
  });

  it('keeps an episode an open request holds', async () => {
    listing([HELD]);

    expect(await screen.findByRole('button', { name: 'Kept for an open request' })).toBeTruthy();
  });

  it('follows one episode from its row', async () => {
    listing([UNTITLED]);

    press(await screen.findByRole('button', { name: 'Follow S01E02 · Shogun' }));

    expect(await screen.findByText('S01E02 is followed')).toBeTruthy();
  });

  it('stops following one episode from its row', async () => {
    listing([ANJIN]);

    press(await screen.findByRole('button', { name: 'Stop following S01E01 · Shogun' }));

    expect(await screen.findByText('S01E01 is no longer followed')).toBeTruthy();
  });

  it('follows a whole season from its header', async () => {
    listing([ANJIN]);

    press(await screen.findByRole('button', { name: 'Follow Season 1 · Shogun' }));

    expect(await screen.findByText('Season 1 is followed')).toBeTruthy();
  });

  it('asks before it stops following a whole season', async () => {
    followingAll();

    press(await screen.findByRole('button', { name: 'Stop following Season 1 · Shogun' }));
    await screen.findByText('Stop following Season 1?');
    press(screen.getByRole('button', { name: 'Stop monitoring' }));

    expect(await screen.findByText('Season 1 is no longer followed')).toBeTruthy();
  });

  it('names the season TMDB numbers zero the specials', async () => {
    openDetail({ ledger: showLedger({ seasons: [seasonOne({ season: 0 })] }) });

    expect(await screen.findByText('Specials')).toBeTruthy();
  });

  it('says so when TMDB lists no episode of the season yet', async () => {
    listing([]);

    expect(await screen.findByText('The episodes are not listed yet')).toBeTruthy();
  });

  it('offers to read a season again when it could not be loaded', async () => {
    openDetail({ monitored: FOLLOWED });

    expect(await screen.findByText('This season could not be loaded.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('the seasons of a show nothing follows', () => {
  it('locks its episodes until the show is followed', async () => {
    windowWidth(1200);
    listing([ANJIN], []);

    expect(await screen.findByText('Anjin')).toBeTruthy();
    expect(
      screen.getAllByRole('button', { name: 'Follow this title to choose its episodes.' }),
    ).toHaveLength(2);
  });
});
