import { ItemId, ShowId } from '@kromatv/client/media';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { catalogueClient, episode, filmCard, seriesCard, showPage } from './catalogue.fixture';
import { itemFromCard, type KeptSource, keptItem, keptShow } from './kept-title';

function sourceWith(downloads: KeptSource['downloads'] = []): KeptSource {
  const { client } = catalogueClient();
  return { client, queryClient: new QueryClient(), downloads };
}

describe('keptItem', () => {
  it('opens a film from its card, with no file to play', () => {
    const source = sourceWith();
    source.queryClient.setQueryData(source.client.query.media.movieCards().queryKey, [
      filmCard('m1', 'Dune'),
    ]);

    const item = keptItem(source, ItemId.parse('m1'));

    expect(item?.title).toBe('Dune');
    expect(item?.files).toEqual([]);
  });

  it('prefers the item a download holds over the card', () => {
    const downloaded = { ...itemFromCard(filmCard('m1', 'Dune')), container: 'mp4' };
    const source = sourceWith([downloaded]);
    source.queryClient.setQueryData(source.client.query.media.movieCards().queryKey, [
      filmCard('m1', 'Dune'),
    ]);

    expect(keptItem(source, ItemId.parse('m1'))?.container).toBe('mp4');
  });

  it('finds an episode in a show page the phone kept', () => {
    const source = sourceWith();
    const show = seriesCard('s1', 'The Office');
    const { queryKey } = source.client.query.media.show(ShowId.parse('s0'));
    source.queryClient.getQueryCache().build(source.queryClient, { queryKey });
    source.queryClient.setQueryData(
      source.client.query.media.show(ShowId.parse('s1')).queryKey,
      showPage(show, [episode('s1', 1, 1), episode('s1', 1, 2)]),
    );

    expect(keptItem(source, ItemId.parse('s1-s1e2'))?.episode).toBe(2);
  });

  it('finds a title being watched in the continue-watching list', () => {
    const source = sourceWith();
    source.queryClient.setQueryData(source.client.query.playback.continueWatching().queryKey, [
      { positionMs: 60_000, durationMs: 2_400_000, updatedAt: '', item: episode('s1', 2, 3) },
    ]);

    expect(keptItem(source, ItemId.parse('s1-s2e3'))?.season).toBe(2);
  });

  it('finds a suggested title', () => {
    const source = sourceWith();
    source.queryClient.setQueryData(source.client.query.playback.forYou().queryKey, [
      itemFromCard(filmCard('m9', 'Heat')),
    ]);

    expect(keptItem(source, ItemId.parse('m9'))?.title).toBe('Heat');
  });

  it('knows nothing of a title the phone never saw', () => {
    expect(keptItem(sourceWith(), ItemId.parse('m1'))).toBeUndefined();
  });
});

describe('keptShow', () => {
  it('lays the downloaded episodes out as seasons, in order', () => {
    const special = { ...episode('s1', 0, 0), season: null, episode: null };
    const numbered = [episode('s1', 2, 1), episode('s1', 1, 2), episode('s1', 1, 1)];
    const source = sourceWith([special, ...numbered, special]);
    source.queryClient.setQueryData(source.client.query.media.showCards().queryKey, [
      seriesCard('s1', 'The Office'),
    ]);

    const detail = keptShow(source, ShowId.parse('s1'));

    expect(detail?.show.title).toBe('The Office');
    expect(detail?.seasons.map((season) => season.number)).toEqual([0, 1, 2]);
    expect(detail?.seasons[1]?.episodes.map((item) => item.episode)).toEqual([1, 2]);
  });

  it('keeps a show with nothing downloaded to its card alone', () => {
    const source = sourceWith([episode('s2', 1, 1)]);
    source.queryClient.setQueryData(source.client.query.media.showCards().queryKey, [
      seriesCard('s1', 'The Office'),
    ]);

    expect(keptShow(source, ShowId.parse('s1'))?.seasons).toEqual([]);
  });

  it('knows nothing of a show missing from the kept catalogue', () => {
    expect(keptShow(sourceWith(), ShowId.parse('s1'))).toBeUndefined();
  });
});
