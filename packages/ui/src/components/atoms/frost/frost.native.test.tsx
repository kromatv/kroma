// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import { Frost, type FrostBackdropProps } from './frost.component';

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
    glass: vi.fn((_props: FrostBackdropProps) => null),
  };
}

describe('the glass a native shell registers', () => {
  it('is what a floating surface wears', () => {
    const { frost, glass } = shell();

    render(
      <KitProvider config={{ frost, glass, ground: 'dark' }}>
        <Frost floats>
          <View style={{ borderRadius: 22 }} />
        </Frost>
      </KitProvider>,
    );

    expect(glass).toHaveBeenCalled();
    expect(frost).not.toHaveBeenCalled();
    expect(glass.mock.calls[0]?.[0]).toMatchObject({ tint: 'dark' });
  });

  it('leaves a surface in the content on the blur', () => {
    const { frost, glass } = shell();

    render(
      <KitProvider config={{ frost, glass, ground: 'dark' }}>
        <Frost>
          <View style={{ borderRadius: 12 }} />
        </Frost>
      </KitProvider>,
    );

    expect(frost).toHaveBeenCalled();
    expect(glass).not.toHaveBeenCalled();
  });

  it('gives a floating surface the blur where the shell has no glass', () => {
    const { frost } = shell();

    render(
      <KitProvider config={{ frost, ground: 'dark' }}>
        <Frost floats>
          <View style={{ borderRadius: 22 }} />
        </Frost>
      </KitProvider>,
    );

    expect(frost).toHaveBeenCalled();
  });
});
