// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { IconButton } from '#ui/components/atoms/icon-button';
import {
  Frost,
  type FrostBackdropProps,
  type GlassBackdropProps,
  type GlassKind,
} from './frost.component';

describe('the blur view a native shell registers', () => {
  it('is asked for a strength and a tint, and for no Android blur method', () => {
    const backdrop = vi.fn((_props: FrostBackdropProps) => null);

    render(
      <KitProvider config={{ frost: backdrop, ground: 'dark' }}>
        <Frost amount={12}>
          <View style={{ borderRadius: 12 }} />
        </Frost>
      </KitProvider>,
    );

    const props = backdrop.mock.calls[0]?.[0];

    expect(props).toMatchObject({ intensity: 48, tint: 'dark' });
    expect(props).not.toHaveProperty('blurMethod');
  });
});

function shell() {
  return {
    frost: vi.fn((_props: FrostBackdropProps) => null),
    glass: vi.fn((_props: GlassBackdropProps) => null),
  };
}

describe('the glass a native shell registers', () => {
  it('is what every frosted surface wears, washed with the fill it asked for', () => {
    const { frost, glass } = shell();

    render(
      <KitProvider config={{ frost, glass, ground: 'dark' }}>
        <Frost>
          <Box radius={12} bg="black/70" />
        </Frost>
      </KitProvider>,
    );

    expect(frost).not.toHaveBeenCalled();
    expect(glass.mock.calls[0]?.[0]).toMatchObject({ tint: 'dark', wash: 'rgba(0, 0, 0, 0.55)' });
  });

  it('gives way to the blur where the shell has none', () => {
    const { frost } = shell();

    render(
      <KitProvider config={{ frost, ground: 'dark' }}>
        <Frost>
          <View style={{ borderRadius: 22 }} />
        </Frost>
      </KitProvider>,
    );

    expect(frost).toHaveBeenCalled();
  });

  it('is not worn by a surface the viewer turned the frost off for', () => {
    const { frost, glass } = shell();

    render(
      <KitProvider config={{ frost, glass, frostEnabled: false }}>
        <Frost>
          <Box radius={12} />
        </Frost>
      </KitProvider>,
    );

    expect(glass).not.toHaveBeenCalled();
  });
});

describe('a glass laid on a glass', () => {
  function stacked(kind: GlassKind, config: Partial<ReturnType<typeof shell>>) {
    return render(
      <KitProvider config={{ ...config, ground: 'dark' }}>
        <Frost kind="bar">
          <Box>
            <Frost kind={kind}>
              <Box testID="inner" bg="white/12" />
            </Frost>
          </Box>
        </Frost>
      </KitProvider>,
    );
  }

  it('is left out, for a surface that only holds content', () => {
    const { frost, glass } = shell();

    stacked('pane', { frost, glass });

    expect(glass.mock.calls.map(([props]) => props.kind)).toEqual(['bar']);
  });

  it('is drawn for a lens, thin enough to see the first through', () => {
    const { frost, glass } = shell();

    stacked('lens', { frost, glass });

    expect(glass.mock.calls.map(([props]) => props.kind)).toEqual(['bar', 'lens']);
    expect(glass.mock.calls[1]?.[0].wash).toBe('rgba(255, 255, 255, 0.12)');
  });

  it('keeps its plain fill where the shell only has a blur', () => {
    const { frost } = shell();

    const { getByTestId } = stacked('lens', { frost });

    expect(frost).toHaveBeenCalledTimes(1);
    expect(getComputedStyle(getByTestId('inner')).backgroundColor).toBe(
      'rgba(255, 255, 255, 0.12)',
    );
  });
});

describe('a surface whose child is a render function', () => {
  it('is refused a layer it has nowhere to put', () => {
    const { glass } = shell();
    const page = (
      <KitProvider config={{ glass }}>
        <Frost>
          <Focusable label="Open">{() => null}</Focusable>
        </Frost>
      </KitProvider>
    );

    expect(() => render(page)).toThrow('call useFrostCoat() instead');
  });
});

describe('a control on the glass', () => {
  it('washes it with the fill it wears while it is on', () => {
    const { glass } = shell();

    render(
      <KitProvider config={{ glass, ground: 'dark' }}>
        <IconButton icon="heart" variant="scrim" active label="Like" />
      </KitProvider>,
    );

    expect(glass.mock.calls.at(-1)?.[0].wash).toBe('rgba(244, 182, 66, 1)');
  });
});
