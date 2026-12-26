import { render } from '@testing-library/react';
import { createRef } from 'react';
import { Text, type View } from 'react-native';
import { describe, expect, it } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { type HostPlace, useHostPlace } from './host-place.hook';
import { isStaticHost } from './static-view';

const ALONE: HostPlace = { direction: 'ltr', insideText: false };

const Where = () => <Text>{String(useHostPlace().insideText)}</Text>;

describe('a box on a device', () => {
  it('is the platform view when it holds nothing to translate', () => {
    expect(isStaticHost({}, ALONE)).toBe(true);
    expect(isStaticHost({ onLayout: () => {}, accessibilityLabel: 'Film' }, ALONE)).toBe(true);
    expect(isStaticHost({ id: undefined }, ALONE)).toBe(true);
  });

  it.each([{ 'aria-label': 'Film' }, { id: 'film' }, { tabIndex: -1 }, { focusable: true }])(
    'is left to React Native, which puts %o in its own words',
    (rest) => {
      expect(isStaticHost(rest, ALONE)).toBe(false);
    },
  );

  it('is left to React Native inside a Text', () => {
    expect(isStaticHost({}, { ...ALONE, insideText: true })).toBe(false);
  });

  it('hands its view to a ref', () => {
    const ref = createRef<View>();

    render(<Box ref={ref} testID="held" />);

    expect(ref.current).not.toBeNull();
  });

  it('knows whether a Text is around it', () => {
    const inText = render(<Where />, { wrapper: Text });

    expect(render(<Where />).container.textContent).toBe('false');
    expect(inText.container.textContent).toBe('true');
  });
});
