// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FrostBackdropProps } from '#ui/components/atoms/frost';
import { KitProvider } from '#ui/configure';
import { Button, type ButtonProps } from './button.component';

afterEach(cleanup);

const backings = (props: Readonly<ButtonProps>) => {
  const frost = vi.fn((_props: FrostBackdropProps) => null);
  const glass = vi.fn((_props: FrostBackdropProps) => null);
  render(
    <KitProvider config={{ frost, glass, ground: 'dark' }}>
      <Button {...props} label="Save" />
    </KitProvider>,
  );
  return [frost.mock.calls.length > 0, glass.mock.calls.length > 0];
};

describe('what is behind a button', () => {
  it('is blurred under a fill that lets it through', () => {
    expect(backings({ variant: 'glass' })).toEqual([true, false]);
    expect(backings({ variant: 'primary' })).toEqual([false, false]);
  });

  it('is the glass of the platform for a button over artwork', () => {
    expect(backings({ variant: 'scrim' })).toEqual([false, true]);
  });

  it('is blurred once a disabled fill fades, and left alone with no fill at all', () => {
    expect(backings({ variant: 'primary', disabled: true })).toEqual([true, false]);
    expect(backings({ variant: 'ghost', disabled: true })).toEqual([false, false]);
  });
});
