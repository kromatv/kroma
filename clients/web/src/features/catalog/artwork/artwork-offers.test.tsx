import { press } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, expect, it } from 'vitest';
import { sizedBy } from '@kromatv/ui/testing';
import { art, offer, offersOf, openArtwork, turnTo } from './artwork-dialog.fixture';

beforeAll(() => sizedBy(() => ({ width: 800, height: 600 })));

async function tilesOf(name: string) {
  const wall = await screen.findByRole('radiogroup', { name });
  return within(wall).findAllByRole('radio');
}

async function namesOf(name: string) {
  const tiles = await tilesOf(name);
  return tiles.map((tile) => tile.getAttribute('aria-label'));
}

const uploadButton = () => screen.getByRole('button', { name: 'Upload a picture' });

async function pressTile(name: string, at: number) {
  const tile = (await tilesOf(name))[at];
  if (!tile) {
    throw new Error('no such picture');
  }
  fireEvent.click(tile);
}

it('offers the pictures TMDB has, each with its language and its size', async () => {
  const poster = [
    offer('fr.jpg', { language: 'fr', width: 2000, height: 3000 }),
    offer('none.jpg', { language: null, current: true }),
    offer('odd.jpg', { language: 'zz' }),
  ];
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');

  expect(await namesOf('Poster')).toEqual([
    'French, 2000 × 3000',
    'No text, 1000 × 1500',
    'ZZ, 1000 × 1500',
  ]);
  const ticked = (await tilesOf('Poster')).map((tile) => tile.getAttribute('aria-checked'));
  expect(ticked).toEqual(['false', 'true', 'false']);
  expect(document.querySelector('img[src="/api/images/fr.jpg"]')).not.toBeNull();
});

it('keeps the picture pressed, then reads both lists again', async () => {
  art.offers.mockResolvedValue(offersOf({ logo: [offer('heat.png')] }));
  art.chooseOffered.mockResolvedValue({ url: '/api/images/chosen-heat.png' });
  openArtwork('show', 's1');
  turnTo('Logo');

  await pressTile('Logo', 0);

  await waitFor(() =>
    expect(art.chooseOffered).toHaveBeenCalledWith(
      { kind: 'show', id: 's1', role: 'logo' },
      'heat.png',
    ),
  );
  await waitFor(() => expect(art.offers).toHaveBeenCalledTimes(2));
  expect(art.get).toHaveBeenCalledTimes(2);
});

it('draws a tick on the picture the title shows and on no other', async () => {
  const poster = [offer('a.jpg'), offer('b.jpg', { current: true })];
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');

  const ticks = (await tilesOf('Poster')).map((tile) => tile.querySelectorAll('svg').length);

  expect(ticks).toEqual([0, 1]);
});

it('keeps the list when TMDB does not answer the second time', async () => {
  art.offers.mockResolvedValueOnce(offersOf({ poster: [offer('a.jpg')] }));
  art.offers.mockRejectedValueOnce(new Error('timed out'));
  art.chooseOffered.mockResolvedValue({ url: '/api/images/chosen-a.jpg' });
  openArtwork('item', 'm1');

  await pressTile('Poster', 0);

  await waitFor(() => expect(art.offers).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(uploadButton()).toHaveProperty('disabled', false));
  expect(await namesOf('Poster')).toHaveLength(1);
  expect(screen.queryByText('TMDB did not answer.')).toBeNull();
});

it('takes no other press while a picture is being kept', async () => {
  const kept = { resolve: () => {} };
  art.offers.mockResolvedValue(offersOf({ poster: [offer('a.jpg'), offer('b.jpg')] }));
  const keeping = new Promise<void>((resolve) => {
    kept.resolve = resolve;
  });
  art.chooseOffered.mockReturnValue(keeping);
  openArtwork('item', 'm1');

  await pressTile('Poster', 0);
  await pressTile('Poster', 1);
  await pressTile('Poster', 0);

  expect(art.chooseOffered).toHaveBeenCalledTimes(1);
  const spinning = (await tilesOf('Poster')).map(
    (tile) => tile.querySelectorAll('[role="progressbar"]').length,
  );
  expect(spinning).toEqual([1, 0]);
  expect(uploadButton()).toHaveProperty('disabled', true);
  expect(screen.getByRole('button', { name: 'From a link' })).toHaveProperty('disabled', true);
  await act(async () => kept.resolve());
  await pressTile('Poster', 1);
  await waitFor(() => expect(art.chooseOffered).toHaveBeenCalledTimes(2));
});

it('shows the pictures of one language once it is picked', async () => {
  const poster = [
    offer('fr.jpg', { language: 'fr' }),
    offer('en.jpg'),
    offer('en-2.jpg'),
    offer('none.jpg', { language: null }),
  ];
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');
  await tilesOf('Poster');

  fireEvent.click(screen.getByLabelText(/^Language/));
  fireEvent.click(await screen.findByText('English', { selector: '[role="option"] *' }));

  expect(await namesOf('Poster')).toEqual(['English, 1000 × 1500', 'English, 1000 × 1500']);
});

it('offers a choice as soon as there are two languages', async () => {
  const poster = [offer('en.jpg'), offer('fr.jpg', { language: 'fr' })];
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');
  await tilesOf('Poster');

  expect(screen.getByLabelText(/^Language/)).toBeTruthy();
});

it('has no language to pick when every picture is in the same one', async () => {
  art.offers.mockResolvedValue(offersOf({ poster: [offer('a.jpg'), offer('b.jpg')] }));
  openArtwork('item', 'm1');
  await tilesOf('Poster');

  expect(screen.queryByLabelText(/^Language/)).toBeNull();
});

it('shows a long list a page at a time', async () => {
  const poster = Array.from({ length: 110 }, (_, i) => offer(`${i}.jpg`));
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');
  expect(await namesOf('Poster')).toHaveLength(48);

  press('Show 48 more');
  expect(await namesOf('Poster')).toHaveLength(96);
  press('Show 14 more');

  expect(await namesOf('Poster')).toHaveLength(110);
  expect(screen.queryByRole('button', { name: /more$/ })).toBeNull();
});

it.each([
  { has: 48, more: [] },
  { has: 49, more: ['Show 1 more'] },
])('offers the rest of $has pictures only when there is some', async ({ has, more }) => {
  const poster = Array.from({ length: has }, (_, i) => offer(`${i}.jpg`));
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');
  await tilesOf('Poster');

  const buttons = screen.queryAllByRole('button', { name: /more$/ });

  expect(buttons.map((button) => button.textContent)).toEqual(more);
});

it('says when TMDB has no such picture', async () => {
  openArtwork('season', 's1:2', ['poster']);

  expect(await screen.findByText('No picture on TMDB.')).toBeTruthy();
  expect(art.offers).toHaveBeenCalledWith('season', 's1:2');
});

it('asks TMDB again when it did not answer', async () => {
  art.offers.mockRejectedValueOnce(new Error('timed out'));
  art.offers.mockResolvedValueOnce(offersOf({ poster: [offer('a.jpg')] }));
  openArtwork('item', 'm1');
  await screen.findByText('TMDB did not answer.');

  press('Try again');

  expect(await namesOf('Poster')).toEqual(['English, 1000 × 1500']);
});

it('stops saying that TMDB did not answer while it is asked again', async () => {
  art.offers.mockRejectedValueOnce(new Error('timed out'));
  art.offers.mockReturnValueOnce(new Promise(() => {}));
  openArtwork('item', 'm1');
  await screen.findByText('TMDB did not answer.');

  press('Try again');

  await waitFor(() => expect(screen.queryByText('TMDB did not answer.')).toBeNull());
});
