import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tvBrowserPlaysAv1 } from './tv-av1';

const AV1_4K60_10BIT = 'video/mp4; codecs="av01.0.13M.10"';

const samsung = (tizen: string) =>
  `Mozilla/5.0 (SMART-TV; LINUX; Tizen ${tizen}) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/${tizen} TV Safari/537.36`;
const lg = (chrome: string) =>
  `Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome} Safari/537.36 WebAppManager`;

function setSaysYesTo(...types: string[]) {
  vi.stubGlobal('MediaSource', { isTypeSupported: (type: string) => types.includes(type) });
}

beforeEach(() => setSaysYesTo(AV1_4K60_10BIT));

describe('whether a television opens AV1 files', () => {
  it.each(['6.0', '6.5', '9.0', '10.0'])('believes a samsung set of tizen %s', (tizen) => {
    expect(tvBrowserPlaysAv1(samsung(tizen))).toBe(true);
  });

  it.each(['3.0', '5.0', '5.5'])('does not believe a samsung set of tizen %s', (tizen) => {
    expect(tvBrowserPlaysAv1(samsung(tizen))).toBe(false);
  });

  it.each(['68.0.3440.106', '120.0.6099.270'])('believes an lg set of chromium %s', (chrome) => {
    expect(tvBrowserPlaysAv1(lg(chrome))).toBe(true);
  });

  it('does not believe an lg set from before webos 5.0', () => {
    expect(tvBrowserPlaysAv1(lg('53.0.2785.34'))).toBe(false);
  });

  it('takes the no of a set its maker lists', () => {
    setSaysYesTo('video/mp4; codecs="av01.0.05M.08"');

    expect([tvBrowserPlaysAv1(samsung('8.0')), tvBrowserPlaysAv1(lg('108.0'))]).toEqual([
      false,
      false,
    ]);
  });

  it('leaves a browser that is not a television out', () => {
    expect(tvBrowserPlaysAv1('Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0 Safari/537.36')).toBe(
      false,
    );
  });
});
