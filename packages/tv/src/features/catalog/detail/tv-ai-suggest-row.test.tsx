// @vitest-environment jsdom

import { ItemId, type Section } from '@kromatv/client/media';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mediaItem, metadata, show } from '#tv/shared/media.fixtures';
import { catalogClient, openCatalog, pick } from '#tv/features/catalog/catalog-stage.fixture';
import { TvAiSuggestRow } from '#tv/features/catalog/detail/tv-ai-suggest-row.component';

const ALIEN = mediaItem({ id: 'm1', title: 'Alien', metadata: metadata({ genres: ['Horror'] }) });
const DUNE = mediaItem({ id: 'm2', title: 'Dune' });
const FROM = show({ id: 's1', title: 'From', metadata: metadata({ genres: ['Mystery'] }) });
const SILO = show({ id: 's2', title: 'Silo' });

const SECTION: Section = {
  id: 'ai',
  title: 'If you liked Arrival',
  reason: 'Slow, strange and quiet.',
  layout: 'rail',
  notes: {},
  items: [
    { type: 'movie', item: ALIEN },
    { type: 'movie', item: DUNE },
    { type: 'show', show: FROM },
    { type: 'show', show: SILO },
  ],
};

const SuggestScreen = () => <TvAiSuggestRow id={ItemId.parse('m0')} />;

const open = (aiSuggest: () => Promise<Section | null>) =>
  openCatalog(
    { screens: { home: SuggestScreen }, client: catalogClient({ media: { aiSuggest } }) },
    (nav) => nav.go('home'),
  );

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(cleanup);

describe('the suggestions under a film', () => {
  it('draws what the server suggests, and why', async () => {
    await open(async () => SECTION);

    expect(screen.getByText('If you liked Arrival')).toBeTruthy();
    expect(screen.getByText('Slow, strange and quiet.')).toBeTruthy();
  });

  it('names the genre of each title, or what it is when it has none', async () => {
    await open(async () => SECTION);

    expect(screen.getByRole('button', { name: 'Alien' }).textContent).toContain('Horror');
    expect(screen.getByRole('button', { name: 'Dune' }).textContent).toContain('Movie');
    expect(screen.getByRole('button', { name: 'From' }).textContent).toContain('Mystery');
    expect(screen.getByRole('button', { name: 'Silo' }).textContent).toContain('Series');
  });

  it('opens a film on its page', async () => {
    const { nav } = await open(async () => SECTION);

    await pick('Alien');

    expect(nav().route).toEqual({ name: 'movie', params: { item: ALIEN } });
  });

  it('opens a series on its page', async () => {
    const { nav } = await open(async () => SECTION);

    await pick('From');

    expect(nav().route).toEqual({ name: 'show', params: { show: FROM } });
  });

  it('gives no reason when the server gave none', async () => {
    await open(async () => ({ ...SECTION, reason: null }));

    expect(screen.queryByText('Slow, strange and quiet.')).toBeNull();
    expect(screen.getByText('If you liked Arrival')).toBeTruthy();
  });

  it('says it is choosing while the server is still at it', async () => {
    await open(async () => null);

    expect(screen.getByText('Preparing AI suggestions…')).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('draws nothing when the server found none', async () => {
    const { container } = await open(async () => ({ ...SECTION, items: [] }));

    expect(container.textContent).toBe('');
  });
});
