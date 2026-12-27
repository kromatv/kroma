import { expect, it } from 'vitest';
import { target as tizen } from '../tizen/tv.target';
import { target as web } from '../tv-web/tv.target';
import { target as webos } from '../webos/tv.target';

const SHELLS = [tizen, web, webos];

it('serves every television shell on a port of its own', () => {
  expect(new Set(SHELLS.map(({ port }) => port)).size).toBe(SHELLS.length);
});

it('reaches older engines on the packaged televisions alone', () => {
  expect(SHELLS.filter(({ legacyChrome }) => legacyChrome).map(({ platform }) => platform)).toEqual(
    ['tizen', 'webos'],
  );
});
