import { expect, it, vi } from 'vitest';
import { tvFile } from './tv-file';

const files = vi.hoisted(() => (version: string) => [
  { target: 'android', url: `https://files.example/phone-${version}.apk` },
  { target: 'androidtv', url: `https://files.example/tv-${version}.apk` },
]);

vi.mock('#site/lib/baked-releases', () => ({
  stable: { downloads: files('0.1.40') },
  canary: [{ builtAt: '2027-01-01T04:00:00Z', downloads: files('canary') }],
}));

it.each([
  ['/tv.apk', 'https://files.example/tv-0.1.40.apk'],
  ['/tv-canary.apk', 'https://files.example/tv-canary.apk'],
])('sends %s to the television app of its channel', (address, file) => {
  const response = tvFile(address);

  expect(response?.status).toBe(302);
  expect(response?.headers.get('location')).toBe(file);
});

it('leaves every other address to the site', () => {
  expect(tvFile('/tv')).toBeNull();
});
