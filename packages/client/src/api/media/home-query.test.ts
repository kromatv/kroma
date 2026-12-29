import { expect, it } from 'vitest';
import { recordRequest } from '../../kroma-client.fixture';
import { homeCardsPath } from './home-query';

it.each([undefined, { layouts: ['hero', 'wide'] as const }])(
  'names the address the client reads the home at, with %o',
  async (options) => {
    const { path } = await recordRequest((client) => client.media.homeCards(options));

    expect(homeCardsPath(options)).toBe(path);
  },
);
