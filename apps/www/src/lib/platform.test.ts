import { describe, expect, it } from 'vitest';
import { guessDevice } from './platform.ts';

const UA = {
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  linux:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  androidTv:
    'Mozilla/5.0 (Linux; Android 14; BRAVIA 4K GB Build/PTT1.220819.001) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 GoogleTV',
  tizen:
    'Mozilla/5.0 (SMART-TV; LINUX; Tizen 7.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/7.0 TV Safari/537.36',
  webos:
    'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.31 Safari/537.36 WebAppManager',
};

const guess = (userAgent: string, maxTouchPoints = 0) => guessDevice({ userAgent, maxTouchPoints });

describe('guessDevice', () => {
  it.each([
    ['mac', 'macos'],
    ['windows', 'windows'],
    ['linux', 'linux'],
    ['iphone', 'iphone'],
    ['android', 'android'],
    ['androidTv', 'android-tv'],
    ['tizen', 'samsung'],
    ['webos', 'lg'],
  ] as const)('knows a reader on %s by what the browser says', (name, device) => {
    expect(guess(UA[name])).toBe(device);
  });

  it('tells an iPad, which says it is a Mac, by its screen', () => {
    expect(guess(UA.mac, 5)).toBe('iphone');
    expect(guess(UA.windows, 10)).toBe('windows');
  });

  it('leaves a Mac with one thing to point with a Mac', () => {
    expect(guess(UA.mac, 1)).toBe('macos');
  });

  it('guesses nothing from a user agent that says nothing', () => {
    expect(guess('')).toBeNull();
    expect(guess('curl/8.7.1')).toBeNull();
  });
});
