import { fireEvent, screen } from '@testing-library/react';
import { act, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { ListRow } from '#ui/components/molecules/list-row';
import { type KitConfig, KitProvider } from '#ui/configure';
import { SURFACE_WIDTH } from '#ui/lib/surface/surface-shell';
import { createInputTestHost } from '#ui/testing-input';
import { Menu, type MenuHold } from './menu.component';

const { render } = createInputTestHost();

const spies = { open: vi.fn(), rename: vi.fn(), remove: vi.fn(), buzz: vi.fn() };

const row = () => screen.getByRole('button', { name: 'Attic' });

function Server({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Menu.Root label="Attic server">
      <Menu.Region asChild>{children}</Menu.Region>
      <Menu.Item icon="pencil" onSelect={spies.rename}>
        Rename
      </Menu.Item>
      <Menu.Item disabled onSelect={() => undefined}>
        Wake up
      </Menu.Item>
      <Menu.Submenu label="Move to">
        <Menu.Item onSelect={() => undefined}>Cabin</Menu.Item>
      </Menu.Submenu>
      <Menu.Item icon="trash" tone="danger" onSelect={spies.remove}>
        Remove
      </Menu.Item>
    </Menu.Root>
  );
}

function show(config: KitConfig = {}) {
  render(
    <KitProvider config={{ buzz: spies.buzz, ...config }}>
      <Server>
        <ListRow.Root onPress={spies.open}>
          <ListRow.Label>Attic</ListRow.Label>
        </ListRow.Root>
      </Server>
    </KitProvider>,
  );
}

function press(ms: number) {
  const target = row();
  fireEvent.mouseDown(target, { button: 0, buttons: 1 });
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  fireEvent.mouseUp(target, { button: 0 });
  fireEvent.click(target);
}

function slideOut() {
  act(() => {
    vi.runAllTimers();
  });
}

const frame = () => {
  const sheet = screen.getAllByRole('menuitem')[0]?.closest('[aria-label="Attic server"]');
  return getComputedStyle(sheet?.parentElement ?? document.body);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  for (const spy of Object.values(spies)) {
    spy.mockClear();
  }
});

describe('<Menu.Region asChild>', () => {
  it('makes its child the region, with no control of its own around it', () => {
    show();

    expect(screen.getAllByRole('button')).toEqual([row()]);
  });

  it('leaves a tap to the child, and opens nothing', () => {
    show();

    press(60);

    expect(spies.open).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(spies.buzz).not.toHaveBeenCalled();
  });

  it('opens the menu when the child is held, which answers with a buzz and is no tap', () => {
    show();

    press(600);

    expect(screen.getByRole('menu', { name: 'Attic server' })).toBeTruthy();
    expect(spies.buzz).toHaveBeenCalledOnce();
    expect(spies.open).not.toHaveBeenCalled();
  });

  it('opens it where the secondary button was pressed, with no buzz', () => {
    show();

    fireEvent.contextMenu(row(), { clientX: 40, clientY: 80 });

    const { left, top } = screen.getByRole('menu').style;
    expect([left, top]).toEqual(['40px', '80px']);
    expect(spies.buzz).not.toHaveBeenCalled();
  });

  it('runs a long press the child has of its own as well', () => {
    const own = vi.fn();
    render(
      <Server>
        <Focusable label="Attic" onLongPress={own} />
      </Server>,
    );

    press(600);

    expect(own).toHaveBeenCalledOnce();
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('hands a screen reader the actions a long press lists, but none it cannot run', () => {
    const handed: MenuHold[] = [];
    function Probe(hold: Readonly<MenuHold>) {
      handed.push(hold);
      return null;
    }

    render(
      <Server>
        <Probe />
      </Server>,
    );
    const actions = handed[0]?.a11yActions ?? [];
    actions.at(-1)?.onSelect();

    expect(actions.map(({ label }) => label)).toEqual(['Rename', 'Remove']);
    expect(spies.remove).toHaveBeenCalledOnce();
  });
});

describe('the dialog of a menu', () => {
  it.each([
    ['a television', 'tv', SURFACE_WIDTH.md],
    ['a phone', 'phone', SURFACE_WIDTH.sm],
  ] as const)('has the width of %s', (_device, formFactor, width) => {
    render(
      <KitProvider config={{ formFactor, surfaces: 'dialog' }}>
        <Menu.Root label="Attic server" open>
          <Menu.Item onSelect={spies.rename}>Rename</Menu.Item>
        </Menu.Root>
      </KitProvider>,
    );

    const panel = screen.getByRole('dialog', { name: 'Attic server' });

    expect(getComputedStyle(panel).width).toBe(`${width}px`);
  });
});

describe('a region held on a phone', () => {
  const PHONE: KitConfig = { surfaces: 'dialog', formFactor: 'phone' };

  it('opens its menu in a sheet from the bottom of the screen', () => {
    show(PHONE);

    press(600);

    expect([frame().bottom, frame().left, frame().right]).toEqual(['0px', '0px', '0px']);
    expect(screen.getByRole('menuitem', { name: 'Remove' })).toBeTruthy();
  });

  it('draws its lines at the size a list has on a phone', () => {
    show(PHONE);
    press(600);

    const line = getComputedStyle(screen.getByRole('menuitem', { name: 'Remove' }));

    expect(line.minHeight).toBe('58px');
  });

  it('goes into a submenu in the same sheet, and back', () => {
    show(PHONE);
    press(600);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to' }));
    const inside = screen.getAllByRole('menuitem').map((entry) => entry.textContent);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(inside).toEqual(['Cabin']);
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeTruthy();
  });

  it('runs the line that was picked, and closes', () => {
    show(PHONE);
    press(600);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));
    slideOut();

    expect(spies.remove).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menuitem', { name: 'Remove' })).toBeNull();
  });

  it('is headed by what was held, beside a button that closes it', () => {
    render(
      <KitProvider config={PHONE}>
        <Menu.Root label="Attic server">
          <Menu.Region asChild>
            <Focusable label="Attic" />
          </Menu.Region>
          <Menu.Header>
            <Text>attic.example</Text>
          </Menu.Header>
          <Menu.Item onSelect={spies.rename}>Rename</Menu.Item>
        </Menu.Root>
      </KitProvider>,
    );
    press(600);
    const headed = screen.getByText('attic.example');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    slideOut();

    expect(headed).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Rename' })).toBeNull();
  });

  it('leaves the menu of a trigger in its dialog', () => {
    render(
      <KitProvider config={PHONE}>
        <Menu.Root label="Attic server">
          <Menu.Trigger />
          <Menu.Item onSelect={spies.rename}>Rename</Menu.Item>
        </Menu.Root>
      </KitProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Attic server' }));

    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeTruthy();
    expect(frame().bottom).not.toBe('0px');
  });
});
