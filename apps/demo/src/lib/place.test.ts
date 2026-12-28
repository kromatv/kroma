import { describe, expect, it } from 'vitest';
import { addressOf, clientOf, HOME, pageOf } from '#demo/lib/place';

describe('clientOf', () => {
  it.each([
    ['/tv', 'tv'],
    ['/tv/', 'tv'],
    ['/admin', 'admin'],
    ['/admin/users', 'admin'],
    ['/web', 'web'],
    ['/movies/7', 'web'],
    ['/tvshows', 'web'],
    ['/administrators', 'web'],
  ])('knows that %s is of the %s', (path, client) => {
    expect(clientOf(path)).toBe(client);
  });
});

describe('pageOf', () => {
  it.each([
    ['/tv', HOME.tv],
    ['/tv/anything', HOME.tv],
    ['/web', HOME.web],
    ['/admin/users?page=2', '/admin/users?page=2'],
    ['/movies/7', '/movies/7'],
  ])('shows %s as the page %s', (address, page) => {
    expect(pageOf(address)).toBe(page);
  });

  it.each([
    ['https://demo//elsewhere.test/page?a=1', '/elsewhere.test/page?a=1'],
    ['https://demo/.//elsewhere.test', '/elsewhere.test'],
    ['https://demo//tv', HOME.tv],
  ])('keeps %s on the demo, as the page %s', (address, page) => {
    expect(pageOf(address)).toBe(page);
  });
});

describe('addressOf', () => {
  it.each([
    [HOME.tv, '/tv'],
    [HOME.web, '/web'],
    ['/?tab=films', '/?tab=films'],
    ['/admin/users?page=2', '/admin/users?page=2'],
  ])('writes the page %s as %s', (page, address) => {
    expect(addressOf(page)).toBe(address);
  });
});
