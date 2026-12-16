// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageScrollContext } from '#ui/lib/scroll/reveal-contexts';
import { layout, onScreen } from '#ui/testing';
import { Sidebar } from './sidebar.component';

afterEach(cleanup);

function Rows({ current }: Readonly<{ current: string }>) {
  return (
    <Sidebar.Root>
      <Sidebar.Aside>
        <Sidebar.Group>
          {['Home', 'Logs'].map((name) => (
            <Sidebar.Item key={name} current={name === current}>
              {name}
            </Sidebar.Item>
          ))}
        </Sidebar.Group>
      </Sidebar.Aside>
    </Sidebar.Root>
  );
}

function inBand(ui: ReactElement, reveal: () => void) {
  const view = render(onScreen(<PageScrollContext value={reveal}>{ui}</PageScrollContext>));
  const room = [...view.container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  layout(room ?? view.container, { width: 1024, height: 720 });
  return view;
}

const askedFor = (reveal: ReturnType<typeof vi.fn>) => reveal.mock.lastCall?.[0]?.current;

describe('the current row of a sidebar', () => {
  it('asks the band it scrolls in to show it', () => {
    const reveal = vi.fn();

    inBand(<Rows current="Logs" />, reveal);

    expect(reveal).toHaveBeenCalledTimes(1);
    expect(askedFor(reveal)).toBe(screen.getByRole('link', { name: 'Logs' }));
  });

  it('asks again for the row that becomes current', () => {
    const reveal = vi.fn();
    const view = inBand(<Rows current="Logs" />, reveal);

    view.rerender(
      onScreen(
        <PageScrollContext value={reveal}>
          <Rows current="Home" />
        </PageScrollContext>,
      ),
    );

    expect(reveal).toHaveBeenCalledTimes(2);
    expect(askedFor(reveal)).toBe(screen.getByRole('link', { name: 'Home' }));
  });
});
