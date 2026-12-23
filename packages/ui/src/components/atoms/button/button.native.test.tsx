// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FrostBackdropProps, GlassBackdropProps } from '#ui/components/atoms/frost';
import { KitProvider } from '#ui/configure';
import { KROMA, KROMA_LIGHT, type Theme, ThemeProvider } from '#ui/core';
import { Button, type ButtonProps } from './button.component';

afterEach(cleanup);

const backings = (props: Readonly<ButtonProps>) => {
  const frost = vi.fn((_props: FrostBackdropProps) => null);
  const glass = vi.fn((_props: GlassBackdropProps) => null);
  render(
    <KitProvider config={{ frost, glass, ground: 'dark' }}>
      <Button {...props} label="Save" />
    </KitProvider>,
  );
  return [frost.mock.calls.length > 0, glass.mock.calls.length > 0];
};

const asDrawn = (color: string) => {
  const probe = document.createElement('i');
  probe.style.borderTopColor = color;
  return probe.style.borderTopColor;
};

const edgesUnder = (theme: Theme) => {
  const { container } = render(
    <KitProvider config={{ frost: () => null }}>
      <ThemeProvider theme={theme}>
        <Button variant="glass" label="Save" />
      </ThemeProvider>
    </KitProvider>,
  );
  const nodes = [...container.querySelectorAll('*')];
  return nodes.map((node) => getComputedStyle(node).borderTopColor);
};

describe('the edge of a button over a blur', () => {
  it('is drawn in the colour of the theme it is under', () => {
    expect(edgesUnder(KROMA_LIGHT)).toContain(asDrawn(KROMA_LIGHT.colors.borderStrong));
    expect(edgesUnder(KROMA)).toContain(asDrawn(KROMA.colors.borderStrong));
  });
});

describe('what is behind a button', () => {
  it('is the glass of the platform under a fill that lets it through', () => {
    expect(backings({ variant: 'glass' })).toEqual([false, true]);
    expect(backings({ variant: 'primary' })).toEqual([false, false]);
  });

  it('is the glass of the platform for a button over artwork', () => {
    expect(backings({ variant: 'scrim' })).toEqual([false, true]);
  });

  it('is glass once a disabled fill fades, and left alone with no fill at all', () => {
    expect(backings({ variant: 'primary', disabled: true })).toEqual([false, true]);
    expect(backings({ variant: 'ghost', disabled: true })).toEqual([false, false]);
  });
});
