// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { picturesAhead } from './pictures-ahead';

const asked: HTMLImageElement[] = [];

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal('Image', function Picture() {
    const picture = document.createElement('img');
    asked.push(picture);
    return picture;
  });
});

const addresses = () => asked.map((picture) => picture.getAttribute('src'));

const arrived = (picture: HTMLImageElement | undefined) =>
  picture && vi.spyOn(picture, 'complete', 'get').mockReturnValue(true);

const onTheWay = (picture: HTMLImageElement | undefined) =>
  picture && vi.spyOn(picture, 'complete', 'get').mockReturnValue(false);

it('fetches every picture of the page about to open', () => {
  picturesAhead(['/backdrop.webp', '/poster.webp']);

  expect(addresses()).toEqual(['/backdrop.webp', '/poster.webp']);
});

it('stops fetching what another page wanted, and keeps what already came', () => {
  picturesAhead(['/came.webp', '/coming.webp']);
  arrived(asked[0]);
  onTheWay(asked[1]);

  picturesAhead(['/next.webp']);

  expect(addresses()).toEqual(['/came.webp', null, '/next.webp']);
});
