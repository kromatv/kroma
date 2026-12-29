import { press } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { art, openArtwork, pictures, turnTo } from './artwork-dialog.fixture';

const PICKED = new File(['picture'], 'poster.png', { type: 'image/png' });
const PICKED_URL = 'blob:http://localhost/picked';
const LINK = 'https://images.example/poster.png';
const createObjectURL = vi.fn(() => PICKED_URL);
const revokeObjectURL = vi.fn();

beforeEach(() => {
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
});

function upload(file: File) {
  const input = document.querySelector('input[type="file"]');
  if (!input) {
    throw new Error('no file input');
  }
  fireEvent.change(input, { target: { files: [file] } });
}

async function typeLink(address: string) {
  press('From a link');
  const field = await screen.findByLabelText('Image address');
  fireEvent.change(field, { target: { value: address } });
  return field;
}

function pictureCannotBeDrawn() {
  vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function refuse(
    this: HTMLImageElement,
  ) {
    queueMicrotask(() => this.onerror?.(new Event('error')));
  });
}

const drawn = (url: string) => document.querySelector(`img[src="${url}"]`) !== null;

it('opens the picked picture to be framed rather than sending it as it is', () => {
  openArtwork('item', 'm1');

  upload(PICKED);

  expect(screen.getByRole('button', { name: 'Move the picture' })).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'Backdrop' })).toBeNull();
  expect(createObjectURL).toHaveBeenCalledWith(PICKED);
  expect(art.choose).not.toHaveBeenCalled();
});

it('goes back to the picture it came from when the framing is cancelled', () => {
  openArtwork('item', 'm1');
  turnTo('Backdrop');
  upload(PICKED);

  press('Cancel');

  expect(screen.queryByRole('button', { name: 'Move the picture' })).toBeNull();
  expect(screen.getByRole('radio', { name: 'Backdrop', checked: true })).toBeTruthy();
  expect(revokeObjectURL).toHaveBeenCalledWith(PICKED_URL);
  expect(art.choose).not.toHaveBeenCalled();
});

it('sends the picture as picked for the poster when the browser cannot draw the crop', async () => {
  pictureCannotBeDrawn();
  art.choose.mockResolvedValue({ url: '/api/images/chosen-a.webp' });
  openArtwork('item', 'm1');
  upload(PICKED);

  press('Use this picture');

  await waitFor(() =>
    expect(art.choose).toHaveBeenCalledWith({ kind: 'item', id: 'm1', role: 'poster' }, PICKED),
  );
});

it.each([
  { kind: 'season', id: 's1:2', role: 'poster' },
  { kind: 'item', id: 'e1', role: 'still' },
] as const)('changes only the $role of a $kind that has one picture', async (subject) => {
  const { kind, id, role } = subject;
  pictureCannotBeDrawn();
  art.choose.mockResolvedValue({ url: '/api/images/chosen-s.webp' });
  openArtwork(kind, id, [role]);
  expect(screen.queryByRole('radio')).toBeNull();
  upload(PICKED);

  press('Use this picture');

  await waitFor(() => expect(art.choose).toHaveBeenCalledWith({ kind, id, role }, PICKED));
  expect(art.get).toHaveBeenCalledWith(kind, id);
});

it.each([
  { kind: 'item', id: 'm1', tabs: ['Poster', 'Backdrop', 'Logo'] },
  { kind: 'show', id: 's1', tabs: ['Poster', 'Backdrop', 'Logo', 'Banner'] },
  { kind: 'season', id: 's1:2', tabs: ['Poster', 'Banner'] },
] as const)('offers the pictures a $kind has', ({ kind, id, tabs }) => {
  openArtwork(kind, id);

  expect(screen.getAllByRole('radio').map((tab) => tab.textContent)).toEqual(tabs);
});

it('says where a banner shows and looks for none on TMDB', async () => {
  art.get.mockResolvedValue(pictures({}, { banner: '/api/images/beside-b.webp' }));
  openArtwork('season', 's1:2');
  expect(screen.getByText('On TMDB')).toBeTruthy();

  turnTo('Banner');

  expect(await screen.findByText(/^Shown above the episodes/)).toBeTruthy();
  expect(drawn('/api/images/beside-b.webp')).toBe(true);
  expect(screen.queryByText('On TMDB')).toBeNull();
});

it('frames an uploaded banner before it is sent for the season', async () => {
  pictureCannotBeDrawn();
  art.choose.mockResolvedValue({ url: '/api/images/chosen-b.webp' });
  openArtwork('season', 's1:2');
  turnTo('Banner');
  upload(PICKED);

  press('Use this picture');

  await waitFor(() =>
    expect(art.choose).toHaveBeenCalledWith({ kind: 'season', id: 's1:2', role: 'banner' }, PICKED),
  );
});

it('sends a picked logo as it is, without a frame', async () => {
  art.choose.mockResolvedValue({ url: '/api/images/chosen-c.webp' });
  openArtwork('show', 's1');
  turnTo('Logo');

  upload(PICKED);

  await waitFor(() =>
    expect(art.choose).toHaveBeenCalledWith({ kind: 'show', id: 's1', role: 'logo' }, PICKED),
  );
  expect(screen.queryByRole('button', { name: 'Move the picture' })).toBeNull();
  expect(createObjectURL).not.toHaveBeenCalled();
});

it('restores the automatic picture only where one was chosen', async () => {
  art.get.mockResolvedValue(pictures({ backdrop: '/api/images/chosen-b.webp' }));
  art.reset.mockResolvedValue(undefined);
  openArtwork('show', 's1');
  await screen.findByText('No picture');
  expect(screen.queryByRole('button', { name: 'Restore the automatic picture' })).toBeNull();
  turnTo('Backdrop');

  press('Restore the automatic picture');

  await waitFor(() =>
    expect(art.reset).toHaveBeenCalledWith({ kind: 'show', id: 's1', role: 'backdrop' }),
  );
});

it('says why a picture was refused', async () => {
  art.choose.mockRejectedValue(new Error('unreadable'));
  openArtwork('item', 'm1');
  turnTo('Logo');

  upload(PICKED);

  expect(await screen.findByText('Could not update the artwork.')).toBeTruthy();
});

it('says when the pictures of the title could not be read', async () => {
  art.get.mockRejectedValue(new Error('down'));
  openArtwork('item', 'm1');

  expect(await screen.findByText('Could not load the chosen artwork.')).toBeTruthy();
});

it('shows each picture as the title shows it and says which one was chosen', async () => {
  const chosen = { poster: '/api/images/chosen-a.webp' };
  const shown = { poster: '/api/images/fetched-a.webp', logo: '/api/images/logo.webp' };
  art.get.mockResolvedValue(pictures(chosen, shown));
  openArtwork('item', 'm1');

  expect(await screen.findByText('Chosen')).toBeTruthy();
  expect(drawn(chosen.poster)).toBe(true);
  turnTo('Logo');
  expect(screen.getByText('Automatic')).toBeTruthy();
  expect(drawn(shown.logo)).toBe(true);
  turnTo('Backdrop');
  expect(screen.getByText('No picture')).toBeTruthy();
});

it('shows a chosen picture on a server that does not say what the title shows', async () => {
  art.get.mockResolvedValue({ poster: '/api/images/chosen-a.webp', backdrop: null });
  openArtwork('item', 'm1');

  expect(await screen.findByText('Chosen')).toBeTruthy();
  expect(drawn('/api/images/chosen-a.webp')).toBe(true);
});

it('names the title once, under what it edits, and closes from its own header', async () => {
  openArtwork('item', 'm1');

  expect(screen.getAllByText('Heat')).toHaveLength(1);
  expect(screen.getByText('Artwork')).toBeTruthy();
  press('Close');

  await waitFor(() => expect(screen.queryByText('Poster')).toBeNull());
});

it('sends the address typed as the poster of the title, then puts the field away', async () => {
  art.chooseLink.mockResolvedValue({ url: '/api/images/chosen-e.webp' });
  openArtwork('item', 'm1');

  await typeLink(`  ${LINK} `);
  press('Use this picture');

  await waitFor(() =>
    expect(art.chooseLink).toHaveBeenCalledWith({ kind: 'item', id: 'm1', role: 'poster' }, LINK),
  );
  await waitFor(() => expect(screen.queryByLabelText('Image address')).toBeNull());
  expect(createObjectURL).not.toHaveBeenCalled();
});

it('sends the address when Enter is pressed in the field', async () => {
  art.chooseLink.mockResolvedValue({ url: '/api/images/chosen-f.webp' });
  openArtwork('show', 's1');
  turnTo('Backdrop');

  const field = await typeLink(LINK);
  fireEvent.keyDown(field, { key: 'Enter', code: 'Enter' });

  await waitFor(() =>
    expect(art.chooseLink).toHaveBeenCalledWith({ kind: 'show', id: 's1', role: 'backdrop' }, LINK),
  );
});

it('keeps the address and says why when the picture cannot be fetched', async () => {
  art.chooseLink.mockRejectedValue(new Error('unreachable'));
  openArtwork('item', 'm1');

  await typeLink(LINK);
  press('Use this picture');

  expect(await screen.findByText('Could not update the artwork.')).toBeTruthy();
  expect(screen.getByLabelText('Image address')).toBeTruthy();
});

it('sends nothing until an address is typed', async () => {
  openArtwork('item', 'm1');

  await typeLink('   ');
  press('Use this picture');

  expect(art.chooseLink).not.toHaveBeenCalled();
});
