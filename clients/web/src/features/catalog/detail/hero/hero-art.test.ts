// @vitest-environment jsdom
import { windowWidth } from '@kromatv/ui/testing';
import { beforeEach, expect, it, vi } from 'vitest';
import { heroArtAhead, heroBackdropUrl } from './hero-art';

const asked: string[] = [];

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal(
    'Image',
    class {
      set src(address: string) {
        asked.push(address);
      }
      removeAttribute = vi.fn();
    },
  );
});

const ART = { poster: '/api/images/poster.webp', backdrop: '/api/images/backdrop.webp' };

it('fetches the backdrop at the width the page draws it, and the poster beside the text', () => {
  windowWidth(1280);

  heroArtAhead(ART);

  expect(asked).toEqual([heroBackdropUrl(ART.backdrop), ART.poster]);
  expect(asked[0]).toBe('/api/images/backdrop.webp?w=1280');
});

it('leaves the poster out on a phone, which draws none', () => {
  windowWidth(390);

  heroArtAhead(ART);

  expect(asked).toEqual([heroBackdropUrl(ART.backdrop)]);
});

it('draws the backdrop at one width where there is no window, on the server', () => {
  vi.stubGlobal('window', undefined);

  expect(heroBackdropUrl(ART.backdrop)).toBe('/api/images/backdrop.webp?w=960');
});

it('fetches nothing in the place of a backdrop a title does not have', () => {
  windowWidth(1280);

  heroArtAhead({ ...ART, backdrop: null });

  expect(asked).toEqual([ART.poster]);
});
