// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FrostBackdropProps, GlassBackdropProps } from '#ui/components/atoms/frost';
import { KitProvider } from '#ui/configure';
import { IconButton, type IconButtonProps } from './icon-button.component';

afterEach(cleanup);

const backings = (props: Readonly<IconButtonProps>) => {
  const frost = vi.fn((_props: FrostBackdropProps) => null);
  const glass = vi.fn((_props: GlassBackdropProps) => null);
  render(
    <KitProvider config={{ frost, glass, ground: 'dark' }}>
      <IconButton {...props} icon="x" label="Close" />
    </KitProvider>,
  );
  return [frost.mock.calls.length > 0, glass.mock.calls.length > 0];
};

describe('what is behind an icon button', () => {
  it('is the glass of the platform over artwork', () => {
    expect(backings({ variant: 'glass' })).toEqual([false, true]);
    expect(backings({ variant: 'scrim' })).toEqual([false, true]);
  });

  it('is glass under the red wash of a destructive one', () => {
    expect(backings({ variant: 'danger' })).toEqual([false, true]);
  });

  it('is nothing for one on a page, until it is on', () => {
    expect(backings({ variant: 'ghost' })).toEqual([false, false]);
    expect(backings({ variant: 'ghost', active: true })).toEqual([false, true]);
  });
});
