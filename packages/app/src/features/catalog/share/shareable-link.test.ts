import { appLink } from '@kromatv/site-meta';
import { expect, it, vi } from 'vitest';
import { shareableLink } from './shareable-link';

const AT_HOME = { origin: 'http://192.168.1.5:4040', path: '/movies/m1' };

const answering = (address: () => Promise<{ url: string | null }>) =>
  shareableLink({ server: { address, direct: vi.fn(), time: vi.fn() } }, AT_HOME);

it('names the server by its address away from home', async () => {
  const link = await answering(async () => ({ url: 'https://films.example.com' }));

  expect(link).toBe(appLink('https://films.example.com/movies/m1'));
});

it.each([
  ['has no other', async () => ({ url: null })],
  ['is too old to say', () => Promise.reject(new Error('404'))],
])('names it by the address in use when the server %s', async (_, address) => {
  const link = await answering(address);

  expect(link).toBe(appLink('http://192.168.1.5:4040/movies/m1'));
});
