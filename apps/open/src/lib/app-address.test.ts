import { describe, expect, it } from 'vitest';
import { appAddress, deviceOf } from '#open/lib/app-address';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
const page = new URL('https://films.example.com/join?invite=tok_1&from=mail');

describe('deviceOf', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15', 5, 'apple'],
    ['Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 Chrome/143', 5, 'android'],
    [MAC, 5, 'apple'],
    [MAC, 0, 'computer'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143', 10, 'computer'],
  ])('reads %s with %i fingers as %s', (userAgent, maxTouchPoints, device) => {
    expect(deviceOf({ userAgent, maxTouchPoints })).toBe(device);
  });
});

describe('appAddress', () => {
  it('hands the whole page to the app through its own scheme', () => {
    const address = new URL(appAddress(page, 'apple'));

    expect(address.protocol + address.host).toBe('kroma:open');
    expect(address.searchParams.get('page')).toBe(page.href);
  });

  it('names the app and where to get it on Android', () => {
    const [route, intent] = appAddress(page, 'android').split('#Intent;');

    expect(new URLSearchParams(route?.split('?')[1]).get('page')).toBe(page.href);
    expect(intent?.split(';')).toEqual([
      'scheme=kroma',
      'package=tv.kroma.app',
      'S.browser_fallback_url=https%3A%2F%2Fkroma.tv%2Fdownload',
      'end',
    ]);
  });
});
