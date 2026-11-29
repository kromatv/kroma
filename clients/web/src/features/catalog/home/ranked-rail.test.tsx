// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { motion, RING_ROOM } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { DARK_ROW } from '#web/features/catalog/home/dark-row.fixture';

vi.mock('#web/features/catalog/home/entry-link', () => ({
  entryLink: (_entry: unknown, children: ReactNode) => <a href="/shows/s1">{children}</a>,
}));
vi.mock('#web/shared/lib/auth', () => ({
  useAuth: () => ({
    client: {
      media: {
        artwork: {
          showPosterFor: () => '/p.jpg',
          posterFor: () => '/p.jpg',
          backdropFor: () => null,
        },
      },
    },
  }),
}));
vi.mock('#web/shared/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#web/shared/ui')>()),
  Image: () => null,
}));

import { RankedRail } from '#web/features/catalog/home/ranked-rail.component';

afterEach(cleanup);

function paddedAbove(element: Element): string {
  let box = element.parentElement;
  while (box && getComputedStyle(box).paddingTop === '0px') {
    box = box.parentElement;
  }
  return box ? getComputedStyle(box).paddingTop : '0px';
}

it('leaves room above a tile for its ring while the pointer lifts it', () => {
  render(
    <I18nProvider locale="en">
      <RankedRail section={DARK_ROW} />
    </I18nProvider>,
  );

  expect(paddedAbove(screen.getByRole('link'))).toBe(`${RING_ROOM - motion.focusLift}px`);
});
