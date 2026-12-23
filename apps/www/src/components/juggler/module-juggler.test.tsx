// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Catalog } from '#site/lib/catalog';
import { deviceByHand } from '#site/lib/device.fixture';
import { toSiteCatalog } from '#site/lib/modules';
import { watchByHand } from '#site/lib/watcher.fixture';
import type { LiveJugglerProps } from './live-juggler.component';
import { ModuleJuggler } from './module-juggler.component';

vi.mock('#site/components/juggler/live-juggler.component', () => ({
  LiveJuggler: ({ icons, onTurn, mood }: LiveJugglerProps) => (
    <button type="button" onClick={() => onTurn?.([1])}>
      {[mood, ...icons].join(' ')}
    </button>
  ),
}));

const { modules } = toSiteCatalog(
  Catalog.parse({
    modules: [
      { id: 'a', name: 'Lights', icon: 'data:image/svg+xml;base64,AAA' },
      { id: 'b', name: 'VPN' },
    ],
  }),
);

const litNames = (container: HTMLElement) =>
  [...container.querySelectorAll('.juggler-name-up')].map(({ textContent }) => textContent);

async function juggling() {
  const { enter } = watchByHand();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  deviceByHand();
  const { container } = render(<ModuleJuggler modules={modules} />);
  act(() => enter());
  return { container, juggler: await screen.findByRole('button', { hidden: true }) };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ModuleJuggler', () => {
  it('names every module, and lights the names of the ones in the air', async () => {
    const { container, juggler } = await juggling();
    expect(screen.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      'Lights',
      'VPN',
    ]);
    expect(litNames(container)).toEqual([]);

    act(() => juggler.click());

    expect(litNames(container)).toEqual(['VPN']);
  });

  it('throws the icon of KROMA for a module that has none', async () => {
    const { juggler } = await juggling();

    expect(juggler.textContent).toMatch(/^joy data:image\/svg\+xml;base64,AAA \/favicon\.svg$/);
  });
});
