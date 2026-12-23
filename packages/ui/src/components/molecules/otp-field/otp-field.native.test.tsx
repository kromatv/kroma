// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GlassBackdropProps } from '#ui/components/atoms/frost';
import { KitProvider } from '#ui/configure';
import { KROMA, KROMA_LIGHT, type Theme, ThemeProvider } from '#ui/core';
import { OtpField } from './index';

afterEach(cleanup);

function tintsUnder(theme: Theme) {
  const glass = vi.fn((_props: GlassBackdropProps) => null);
  render(
    <KitProvider config={{ glass }}>
      <ThemeProvider theme={theme}>
        <OtpField.Root label="Code" maxLength={2} value="1">
          <OtpField.Group>
            <OtpField.Slot />
            <OtpField.Slot />
          </OtpField.Group>
        </OtpField.Root>
      </ThemeProvider>
    </KitProvider>,
  );
  return new Set(glass.mock.calls.map(([props]) => props.tint));
}

describe('the cells of a code', () => {
  it('are glass of the theme they are under', () => {
    expect(tintsUnder(KROMA_LIGHT)).toEqual(new Set(['light']));
    expect(tintsUnder(KROMA)).toEqual(new Set(['dark']));
  });
});
