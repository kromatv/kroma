import type { KromaModule } from '@kromatv/module-sdk';
import { render } from '@testing-library/react';
import { createElement, Suspense } from 'react';
import { expect, it, vi } from 'vitest';

const entries = import.meta.glob<KromaModule>('../../../../modules/*/ui/src/module.ts', {
  eager: true,
  import: 'default',
});

const partsOf = ({ routes = [], slots = [] }: KromaModule) =>
  [...routes, ...Object.values(slots)].map((part) =>
    createElement('component' in part ? part.component : part),
  );

it.each(Object.entries(entries))(
  'keeps what %s draws out of its entry until it is drawn',
  async (_, entry) => {
    const parts = partsOf(entry);

    const { container, unmount } = render(<Suspense fallback="pending">{parts}</Suspense>);
    const shown = container.textContent;
    unmount();
    await vi.dynamicImportSettled();

    expect(parts).not.toEqual([]);
    expect(shown).toBe('pending');
  },
  30_000,
);
