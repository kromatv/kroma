import { fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListRow } from '#ui/components/molecules/list-row';
import { KitProvider } from '#ui/configure';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import type { HeldAreaProps, HeldGroup, HeldLinesProps } from '#ui/lib/surface/held-menu';
import { createInputTestHost } from '#ui/testing-input';
import { Menu, type MenuRootProps } from './menu.component';

const { render } = createInputTestHost();

const listed = vi.fn<(groups: readonly HeldGroup[]) => void>();

const groupsNow = () => listed.mock.lastCall?.[0] ?? [];

function Area({ lift, onOpenChange, children }: Readonly<HeldAreaProps>) {
  return (
    <section aria-label="lifted" data-lift={lift}>
      {children}
      <button type="button" onClick={() => onOpenChange(true)}>
        system opens
      </button>
      <button type="button" onClick={() => onOpenChange(false)}>
        system closes
      </button>
    </section>
  );
}

function Lines({ groups, onPick }: Readonly<HeldLinesProps>) {
  listed(groups);
  return groups
    .flatMap(({ lines }) => lines.flatMap((line) => [line, ...line.groups.flatMap((g) => g.lines)]))
    .map(({ id, label }) => (
      <button key={id} type="button" onClick={() => onPick(id)}>
        {`system: ${label}`}
      </button>
    ));
}

const spies = { open: vi.fn(), play: vi.fn(), move: vi.fn(), sort: vi.fn(), changed: vi.fn() };

function Film(root: Readonly<Partial<MenuRootProps>>) {
  return (
    <Menu.Root label="Heat" {...root}>
      <Menu.Region asChild>
        <ListRow.Root onPress={spies.open}>
          <ListRow.Label>Heat</ListRow.Label>
        </ListRow.Root>
      </Menu.Region>
      <Menu.Item icon="player-play" onSelect={spies.play}>
        Play
      </Menu.Item>
      <Menu.Submenu label="Move to" icon="folder">
        <Menu.Item onSelect={spies.move}>Classics</Menu.Item>
      </Menu.Submenu>
      <Menu.Separator />
      <Menu.Group multiple defaultValue={['seen']}>
        <Menu.GroupLabel>Marks</Menu.GroupLabel>
        <Menu.Item value="seen">Seen</Menu.Item>
        <Menu.Item value="mine">In my list</Menu.Item>
      </Menu.Group>
      <Menu.Separator />
      <Menu.Item icon="trash" tone="danger" disabled onSelect={spies.sort}>
        Remove
      </Menu.Item>
    </Menu.Root>
  );
}

function show(root: Partial<MenuRootProps> = {}) {
  render(
    <KitProvider config={{ surfaces: 'dialog', heldMenu: { Area, Lines, delay: 150 } }}>
      <Film onOpenChange={spies.changed} {...root} />
    </KitProvider>,
  );
}

const reasons = () => spies.changed.mock.calls.map(([open, { reason }]) => [open, reason]);

function press(ms: number) {
  const target = screen.getByRole('button', { name: 'Heat' });
  fireEvent.mouseDown(target, { button: 0, buttons: 1 });
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  fireEvent.mouseUp(target, { button: 0 });
  fireEvent.click(target);
}

const tell = (event: string) => fireEvent.click(screen.getByText(event));

const pick = (label: string) => tell(`system: ${label}`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  listed.mockClear();
  for (const spy of Object.values(spies)) {
    spy.mockClear();
  }
});

describe('a region whose menu the system draws', () => {
  it('stands in the area the system lifts, and says nothing of its lines at rest', () => {
    show();

    press(60);

    expect(screen.getByRole('region', { name: 'lifted' })).toBeTruthy();
    expect(listed).not.toHaveBeenCalled();
    expect(spies.open).toHaveBeenCalledOnce();
  });

  it.each([
    ['on a card', undefined, 'card'],
    ['as it stands when it is a shape of its own', 'bare', 'bare'],
  ] as const)('is lifted %s', (_how, lift, told) => {
    render(
      <KitProvider config={{ heldMenu: { Area, Lines, delay: 150 } }}>
        <Menu.Root label="Heat">
          <Menu.Region lift={lift}>Heat</Menu.Region>
          <Menu.Item onSelect={spies.play}>Play</Menu.Item>
        </Menu.Root>
      </KitProvider>,
    );

    expect(screen.getByRole('region', { name: 'lifted' }).dataset.lift).toBe(told);
  });

  it('gives its lines once held past the delay of the system, which is no tap', () => {
    show();

    press(220);

    const [first, marks, last] = groupsNow();
    expect(first?.lines).toMatchObject([
      { label: 'Play', icon: 'player-play', danger: false, stays: false, groups: [] },
      {
        label: 'Move to',
        icon: 'folder',
        danger: false,
        groups: [{ lines: [{ label: 'Classics' }] }],
      },
    ]);
    expect(marks).toMatchObject({
      label: 'Marks',
      lines: [
        { label: 'Seen', checked: true, stays: true },
        { label: 'In my list', checked: false, stays: true },
      ],
    });
    expect(last?.lines).toMatchObject([{ label: 'Remove', danger: true, disabled: true }]);
    expect(spies.open).not.toHaveBeenCalled();
  });

  it('parts its lines at a separator, and only there', () => {
    render(
      <KitProvider config={{ heldMenu: { Area, Lines, delay: 150 } }}>
        <Menu.Root label="Heat">
          <Menu.Region asChild>
            <ListRow.Root onPress={spies.open}>
              <ListRow.Label>Heat</ListRow.Label>
            </ListRow.Root>
          </Menu.Region>
          <Menu.Item onSelect={spies.play}>Play</Menu.Item>
          <Menu.Header>1995</Menu.Header>
          <Menu.Item onSelect={spies.sort}>Sort</Menu.Item>
          <Menu.Separator />
          <Menu.Item onSelect={spies.move}>Move</Menu.Item>
        </Menu.Root>
      </KitProvider>,
    );

    press(220);

    expect(groupsNow().map(({ lines }) => lines.map(({ label }) => label))).toEqual([
      ['Play', 'Sort'],
      ['Move'],
    ]);
  });

  it('runs the line picked, in the menu or in a submenu', () => {
    show();
    press(220);

    pick('Play');
    pick('Classics');

    expect(spies.play).toHaveBeenCalledOnce();
    expect(spies.move).toHaveBeenCalledOnce();
  });

  it('ticks a choice and leaves the menu open', () => {
    show();
    press(220);
    tell('system opens');

    pick('In my list');

    expect(groupsNow()[1]?.lines.map(({ checked }) => checked)).toEqual([true, true]);
    expect(reasons()).toEqual([[true, 'trigger']]);
  });

  it('says when the system opens and closes it, and draws no surface of its own', () => {
    show();
    press(220);

    tell('system opens');
    const drawn = screen.queryByRole('dialog');
    pick('Play');
    tell('system closes');

    expect(drawn).toBeNull();
    expect(reasons()).toEqual([
      [true, 'trigger'],
      [false, 'select'],
    ]);
  });

  it('says that it was put away when no line was picked', () => {
    show();
    press(220);

    tell('system opens');
    tell('system closes');

    expect(reasons()).toEqual([
      [true, 'trigger'],
      [false, 'outside'],
    ]);
  });

  it('draws its own when the app opens it, or names its presentation', () => {
    show({ open: true, presentation: 'dialog' });

    expect(screen.queryByRole('region', { name: 'lifted' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Play' })).toBeTruthy();
  });

  it('draws its own under a remote', () => {
    render(
      <KitProvider config={{ heldMenu: { Area, Lines, delay: 150 } }}>
        <FocusScope>
          <Film />
        </FocusScope>
      </KitProvider>,
    );

    expect(screen.queryByRole('region', { name: 'lifted' })).toBeNull();
  });
});
