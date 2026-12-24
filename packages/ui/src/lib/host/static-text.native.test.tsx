// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { HostPlace } from './host-place.hook';
import { isStaticText, staticText } from './static-text';

afterEach(cleanup);

const ALONE: HostPlace = { direction: 'ltr', insideText: false };

describe('a string on a device', () => {
  it('is the platform text when it holds words alone', () => {
    expect(isStaticText({ children: 'Film' }, ALONE)).toBe(true);
    expect(isStaticText({ children: ['S', 1], testID: 'x' }, ALONE, { color: 'red' })).toBe(true);
    expect(isStaticText({}, ALONE)).toBe(true);
  });

  it.each([{ children: <b /> }, { children: 'Film', onPress: () => {} }, { numberOfLines: 1 }])(
    'is left to React Native with %o',
    (rest) => {
      expect(isStaticText(rest, ALONE)).toBe(false);
    },
  );

  it('is left to React Native where a style needs its words', () => {
    expect(isStaticText({ children: 'Film' }, ALONE, { userSelect: 'none' })).toBe(false);
    expect(isStaticText({ children: 'Film' }, ALONE, { verticalAlign: 'middle' })).toBe(false);
  });

  it('is left to the Text around it', () => {
    expect(isStaticText({ children: 'Film' }, { ...ALONE, insideText: true })).toBe(false);
  });

  it('draws its words', () => {
    const drawn = render(staticText({ children: ['Season ', 2], lines: 1 }, ALONE));

    expect(drawn.container.textContent).toBe('Season 2');
  });
});
