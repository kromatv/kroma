import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListRow } from '#ui/components/molecules/list-row';
import { type KitConfig, KitProvider } from '#ui/configure';
import type { HeldAreaProps, HeldGroup, HeldLinesProps } from '#ui/lib/surface/held-menu';
import type { SlidingSheetProps } from '#ui/lib/surface/sliding-sheet';
import { createInputTestHost } from '#ui/testing-input';
import { Menu } from './menu.component';

const { render } = createInputTestHost();

const spies = { read: vi.fn(), report: vi.fn(), rated: vi.fn(), listed: vi.fn() };

function TitleActions() {
  spies.read();
  const [seen, setSeen] = useState(false);
  return (
    <Menu.List>
      <Menu.Item icon="eye" onSelect={() => setSeen(!seen)}>
        {seen ? 'Mark as unwatched' : 'Mark as watched'}
      </Menu.Item>
      <Menu.Group row defaultValue="like" onValueChange={(next) => spies.rated(next)}>
        <Menu.Item icon="thumb-up" value="like">
          Like
        </Menu.Item>
        <Menu.Item icon="heart" value="love">
          Love
        </Menu.Item>
        <Menu.Item icon="trash" tone="danger" disabled onSelect={spies.report}>
          Forget
        </Menu.Item>
        <Menu.Item value="none">No idea</Menu.Item>
      </Menu.Group>
      <Menu.Item icon="flag" onSelect={spies.report}>
        Report
      </Menu.Item>
    </Menu.List>
  );
}

function AppSheet({ open, title, children }: Readonly<SlidingSheetProps>) {
  return open ? <section aria-label={title}>{children}</section> : null;
}

function Area({ onHold, onOpenChange, children }: Readonly<HeldAreaProps>) {
  const lift = () => {
    onHold();
    onOpenChange(true);
  };
  return (
    <div>
      {children}
      <button type="button" onClick={lift}>
        system opens
      </button>
    </div>
  );
}

function Lines({ groups, onPick }: Readonly<HeldLinesProps>) {
  spies.listed(groups);
  return groups
    .flatMap(({ lines }) => lines)
    .map(({ id, label }) => (
      <button key={id} type="button" onClick={() => onPick(id)}>
        {`system: ${label}`}
      </button>
    ));
}

const PHONE: KitConfig = { surfaces: 'dialog', formFactor: 'phone', sheet: AppSheet };

const show = (config: KitConfig = { surfaces: 'panel' }) =>
  render(
    <KitProvider config={config}>
      <Menu.Root label="Heat">
        <Menu.Trigger />
        <Menu.Region asChild>
          <ListRow.Root>
            <ListRow.Label>Heat, 1995</ListRow.Label>
          </ListRow.Root>
        </Menu.Region>
        <Menu.Panel>
          <TitleActions />
        </Menu.Panel>
      </Menu.Root>
    </KitProvider>,
  );

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const tile = (name: string) => screen.getByRole('menuitemradio', { name });

const names = (role: string) => screen.getAllByRole(role).map((row) => row.textContent);

const listed = (): readonly HeldGroup[] => spies.listed.mock.lastCall?.[0] ?? [];

beforeEach(() => {
  for (const spy of Object.values(spies)) {
    spy.mockClear();
  }
});

describe('a menu written in a panel', () => {
  it('is worked out from the first opening on', () => {
    show();
    const atRest = spies.read.mock.calls.length;

    press('Heat');

    expect(atRest).toBe(0);
    expect(names('menuitem')).toEqual(['Mark as watched', 'Forget', 'Report']);
    expect(names('menuitemradio')).toEqual(['Like', 'Love', 'No idea']);
  });

  it('runs what is picked, and keeps what its component holds for the next opening', () => {
    show();
    press('Heat');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark as watched' }));
    const closed = screen.queryByRole('menuitem');
    press('Heat');

    expect(closed).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Mark as unwatched' })).toBeTruthy();
  });

  it('is worked out once held where the system draws the menu, its row told apart', () => {
    show({ heldMenu: { Area, Lines, delay: 150 } });
    const atRest = spies.read.mock.calls.length;

    press('system opens');
    press('system: Love');

    expect(atRest).toBe(0);
    expect(listed().map(({ row, lines }) => [row, lines.length])).toEqual([
      [false, 1],
      [true, 4],
      [false, 1],
    ]);
    expect(spies.rated).toHaveBeenCalledExactlyOnceWith('love');
  });

  it('refuses a list that no panel holds', () => {
    expect(() => render(<Menu.List>Report</Menu.List>)).toThrow(
      '<Menu.List> must be used inside <Menu.Panel>',
    );
  });

  it('refuses a panel that no menu holds', () => {
    expect(() => render(<Menu.Panel>Report</Menu.Panel>)).toThrow(
      '<Menu.Panel> must be a direct child of <Menu.Root>',
    );
  });
});

describe('a group laid in a row, in the sheet of a phone', () => {
  it('stands beside its neighbors, apart from the card of the rows around it', () => {
    show(PHONE);

    press('Heat');

    const row = tile('Like').parentElement;
    expect(row).toBe(tile('Love').parentElement);
    expect(row && getComputedStyle(row).flexDirection).toBe('row');
    expect(row?.contains(screen.getByRole('menuitem', { name: 'Report' }))).toBe(false);
  });

  it('says which one is held, and picks another', () => {
    show(PHONE);
    press('Heat');
    const before = [tile('Like'), tile('Love')].map((each) => each.getAttribute('aria-checked'));

    fireEvent.click(tile('Love'));

    expect(before).toEqual(['true', 'false']);
    expect(spies.rated).toHaveBeenCalledExactlyOnceWith('love');
  });

  it('fills the one that is held with the accent, and none of the others', () => {
    show(PHONE);

    press('Heat');
    const fills = ['Like', 'Love', 'No idea'].map(
      (name) => getComputedStyle(tile(name)).backgroundColor,
    );

    expect(fills.map((fill) => fill.includes('accent'))).toEqual([true, false, false]);
  });

  it('takes no press of one that is disabled', () => {
    show(PHONE);
    press('Heat');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Forget' }));

    expect(spies.report).not.toHaveBeenCalled();
  });
});
