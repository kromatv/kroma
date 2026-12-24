// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import {
  Frost,
  type FrostBackdropProps,
  type GlassBackdropProps,
} from '#ui/components/atoms/frost';
import { KitProvider } from '#ui/configure';
import { AlphabetRail } from './alphabet-rail.component';
import { Bubble } from './alphabet-rail-lens';

function rail(config: Parameters<typeof KitProvider>[0]['config']) {
  return render(
    <KitProvider config={config}>
      <AlphabetRail.Root label="Alphabet" onJump={vi.fn()} range={{ first: 'A', last: 'A' }}>
        <AlphabetRail.Item value="A" />
        <AlphabetRail.Item value="B" />
      </AlphabetRail.Root>
    </KitProvider>,
  );
}

describe('the letter under a finger', () => {
  it('is a glass of its own, though the rail already is one', () => {
    const glass = vi.fn((_props: GlassBackdropProps) => null);

    const { getByText } = render(
      <KitProvider config={{ glass }}>
        <Frost kind="bar">
          <Box>
            <Bubble letter="K" y={120} />
          </Box>
        </Frost>
      </KitProvider>,
    );

    expect(getComputedStyle(getByText('K')).userSelect).toBe('none');
    expect(glass.mock.calls.map(([{ kind }]) => kind)).toEqual(['bar', 'lens']);
  });
});

describe('the rail on a native shell', () => {
  it('wears the platform glass the shell registered, in place of its own fill', () => {
    const glass = vi.fn((_props: GlassBackdropProps) => null);

    const { getByLabelText } = rail({ glass });

    expect(glass).toHaveBeenCalled();
    expect(getComputedStyle(getByLabelText('Alphabet')).backgroundColor).toMatch(
      /transparent|rgba\(0, 0, 0, 0\)/,
    );
  });

  it('lays an amber glass on it over the letters on screen', () => {
    const glass = vi.fn((_props: GlassBackdropProps) => null);

    rail({ glass });

    expect(glass.mock.calls.map(([{ kind }]) => kind)).toEqual(['bar', 'lens']);
    expect(glass.mock.lastCall?.[0]).toMatchObject({
      wash: 'rgba(244, 182, 66, 0.8)',
      tint: 'light',
    });
  });

  it('wears no blur where the shell registered only one', () => {
    const frost = vi.fn((_props: FrostBackdropProps) => null);
    rail({ frost });
    expect(frost).not.toHaveBeenCalled();
  });
});
