// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FrostBackdropProps, GlassBackdropProps } from '#ui/components/atoms/frost';
import { KitProvider } from '#ui/configure';
import { AlphabetRail } from './alphabet-rail.component';

function rail(config: Parameters<typeof KitProvider>[0]['config']) {
  return render(
    <KitProvider config={config}>
      <AlphabetRail.Root label="Alphabet" onJump={vi.fn()}>
        <AlphabetRail.Item value="A" />
        <AlphabetRail.Item value="B" />
      </AlphabetRail.Root>
    </KitProvider>,
  );
}

describe('the rail on a native shell', () => {
  it('wears the platform glass the shell registered, in place of its own fill', () => {
    const glass = vi.fn((_props: GlassBackdropProps) => null);

    const { getByLabelText } = rail({ glass });

    expect(glass).toHaveBeenCalled();
    expect(getComputedStyle(getByLabelText('Alphabet')).backgroundColor).toMatch(
      /transparent|rgba\(0, 0, 0, 0\)/,
    );
  });

  it('wears no blur where the shell registered only one', () => {
    const frost = vi.fn((_props: FrostBackdropProps) => null);
    rail({ frost });
    expect(frost).not.toHaveBeenCalled();
  });
});
