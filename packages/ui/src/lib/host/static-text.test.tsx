// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { StyleSheet, Text } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';
import { type HostPlace, useHostPlace } from './host-place.hook';
import { isStaticText, staticText } from './static-text';

afterEach(cleanup);

const s = StyleSheet.create({ title: { color: 'white', fontSize: 18, lineHeight: 22 } });

function Static(props: Readonly<Parameters<typeof staticText>[0]>) {
  return staticText(props, useHostPlace());
}

const Where = () => String(useHostPlace().insideText);

const ALONE: HostPlace = { direction: 'ltr', insideText: false };

const html = (node: React.ReactElement) => render(node).container.innerHTML;

describe('staticText', () => {
  it.each([undefined, 1, 3])('draws what a react-native-web Text draws, at %s lines', (lines) => {
    expect(
      html(
        <Static style={s.title} lines={lines} testID="t">
          Hello
        </Static>,
      ),
    ).toBe(
      html(
        <Text style={s.title} numberOfLines={lines} testID="t">
          Hello
        </Text>,
      ),
    );
  });

  it('knows the Text it is written in', () => {
    expect(html(<Where />)).toBe('false');
    expect(render(<Text>{<Where />}</Text>).container.textContent).toBe('true');
  });

  it('is left to the Text around it, whose span it is', () => {
    expect(isStaticText({ children: 'Film' }, { ...ALONE, insideText: true })).toBe(false);
    expect(isStaticText({}, { ...ALONE, insideText: true })).toBe(false);
  });

  it('takes only strings that need nothing else from a Text', () => {
    expect(isStaticText({ children: 'Film', testID: 'x' }, ALONE)).toBe(true);
    expect(isStaticText({ children: ['S', 1, 'E', 2] }, ALONE)).toBe(true);
    expect(isStaticText({}, ALONE)).toBe(true);
    expect(isStaticText({ children: 'Film', onPress: () => {} }, ALONE)).toBe(false);
    expect(isStaticText({ children: <b /> }, ALONE)).toBe(false);
    expect(isStaticText({ children: 'Film', accessibilityRole: 'header' }, ALONE)).toBe(false);
  });
});
