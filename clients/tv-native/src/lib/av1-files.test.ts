import { beforeEach, describe, expect, it, vi } from 'vitest';

const set = vi.hoisted((): { os: string; version: unknown; panel: number | null } => ({
  os: 'tizen',
  version: 9,
  panel: null,
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return set.os;
    },
    get Version() {
      return set.version;
    },
  },
}));

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => {
    const width = set.panel;
    return width === null ? null : { getPanelSize: () => ({ width, height: (width * 9) / 16 }) };
  },
}));

import { playsAv1Files } from './av1-files';

function tv(os: string, version: unknown, panel: number | null = null) {
  Object.assign(set, { os, version, panel });
}

beforeEach(() => tv('tizen', 9));

describe('whether a television opens AV1 files', () => {
  it('takes samsung at its word from tizen 6.0', () => {
    tv('tizen', 6);

    expect(playsAv1Files()).toBe(true);
  });

  it('leaves out tizen 5.5, which some older sets run with no AV1 decoder', () => {
    tv('tizen', 5.5);

    expect(playsAv1Files()).toBe(false);
  });

  it('leaves out a set that does not say its version', () => {
    tv('tizen', undefined);

    expect(playsAv1Files()).toBe(false);
  });

  it('takes lg at its word for the ultra hd sets from webos 5.0', () => {
    tv('webos', 5, 3840);

    expect(playsAv1Files()).toBe(true);
  });

  it('leaves out the ultra hd lg sets of webos 4.10', () => {
    tv('webos', 4.1, 3840);

    expect(playsAv1Files()).toBe(false);
  });

  it('leaves out a full hd lg set, whatever it runs', () => {
    tv('webos', 9.02, 1920);

    expect(playsAv1Files()).toBe(false);
  });

  it('leaves out an lg set that does not say its panel', () => {
    tv('webos', 9.02);

    expect(playsAv1Files()).toBe(false);
  });

  it.each(['linux', 'macos', 'windows'])(
    'counts on %s, whose player brings its own decoder',
    (os) => {
      tv(os, undefined);

      expect(playsAv1Files()).toBe(true);
    },
  );

  it('says nothing of android tv and apple tv', () => {
    tv('android', 36, 3840);
    const onAndroid = playsAv1Files();
    tv('ios', '26.0', 3840);

    expect([onAndroid, playsAv1Files()]).toEqual([false, false]);
  });
});
