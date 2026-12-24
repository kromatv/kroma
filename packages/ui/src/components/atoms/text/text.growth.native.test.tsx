// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import type { TextProps } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { growth } from '#ui/core/tokens';
import { Text } from './text.component';

const seen = vi.hoisted(() => {
  const props: TextProps[] = [];
  return { props };
});

vi.mock('react-native', async (original) => ({
  ...(await original<typeof import('react-native')>()),
  Text: (props: TextProps) => {
    seen.props.push(props);
    return null;
  },
}));

afterEach(() => {
  cleanup();
  seen.props.length = 0;
});

const cap = () => seen.props.at(-1)?.maxFontSizeMultiplier;

describe('Text under the system text size on a native target', () => {
  it.each([
    ['body', growth.body],
    ['meta', growth.body],
    ['title', growth.largeTitle],
    ['h1', growth.standard],
    ['overline', growth.standard],
    ['hero', growth.none],
    ['bodyTv', growth.standard],
  ] as const)('caps a %s string at its role’s growth', (variant, grow) => {
    render(<Text variant={variant}>Dune</Text>);

    expect(cap()).toBe(grow);
  });

  it('holds a string its style sets larger to its role’s largest size', () => {
    render(<Text style={{ fontSize: 32 }}>Dune</Text>);

    expect(cap()).toBeCloseTo((16 * growth.body) / 32, 6);
  });

  it('lets a caller state a cap of its own', () => {
    render(<Text maxFontSizeMultiplier={growth.none}>3</Text>);

    expect(cap()).toBe(growth.none);
  });

  it('lets a caller ask for no cap at all', () => {
    render(<Text maxFontSizeMultiplier={0}>3</Text>);

    expect(cap()).toBe(0);
  });
});
