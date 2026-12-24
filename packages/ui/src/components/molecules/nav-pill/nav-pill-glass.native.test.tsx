// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GlassBackdropProps } from '#ui/components/atoms/frost';
import { KitProvider } from '#ui/configure';
import { KROMA_LIGHT, ThemeProvider } from '#ui/core';
import { layout } from '#ui/testing';
import { NavPill } from './nav-pill.component';
import type { NavPillOrientation } from './nav-pill-context';

const CELL = { x: 6, y: 6, width: 60, height: 44 };

function bar(orientation: NavPillOrientation, theme?: typeof KROMA_LIGHT) {
  const glass = vi.fn((_props: GlassBackdropProps) => null);
  const { getByLabelText } = render(
    <KitProvider config={{ glass, ground: 'dark' }}>
      <ThemeProvider theme={theme}>
        <NavPill.Root size="sm" tone="neutral" labels="none" orientation={orientation}>
          <NavPill.Backdrop />
          <NavPill.Item icon="home" label="Home" active onPress={vi.fn()} />
          <NavPill.Item icon="search" label="Search" onPress={vi.fn()} />
        </NavPill.Root>
      </ThemeProvider>
    </KitProvider>,
  );
  layout(getByLabelText('Home'), CELL);
  return glass;
}

describe('a bar on glass', () => {
  it.each(['horizontal', 'vertical'] as const)('lays a glass lens on its %s glass', (way) => {
    const drawn = bar(way).mock.calls.map(([{ kind }]) => kind);

    expect(new Set(drawn)).toEqual(new Set(['bar', 'lens']));
  });

  it('smokes its lens on a dark theme, so the lit icon stands out from a bright poster', () => {
    expect(bar('horizontal').mock.lastCall?.[0]).toMatchObject({
      kind: 'lens',
      wash: 'rgba(18, 18, 22, 0.3)',
    });
  });

  it('shades its lens on a light theme, where a white one would not show', () => {
    expect(bar('horizontal', KROMA_LIGHT).mock.lastCall?.[0]).toMatchObject({
      kind: 'lens',
      wash: 'rgba(10, 10, 12, 0.12)',
    });
  });
});
