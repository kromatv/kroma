import { I18nProvider } from '@kromatv/ui';
import { KitProvider, Menu, Text } from '@kromatv/ui/kit';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface DrawerProps {
  ref: Ref<{ present(): void; dismiss(): void }>;
  children: ReactNode;
  onDismiss?: () => void;
}

vi.mock('@gorhom/bottom-sheet', async () => {
  const { useImperativeHandle, useState } = await import('react');
  function BottomSheetModal({ ref, children, onDismiss }: Readonly<DrawerProps>) {
    const [open, setOpen] = useState(false);
    const leave = () => {
      setOpen(false);
      onDismiss?.();
    };
    useImperativeHandle(ref, () => ({ present: () => setOpen(true), dismiss: leave }));
    return open ? (
      <section aria-label="drawer">
        {children}
        <button type="button" onClick={leave}>
          slide down
        </button>
      </section>
    ) : null;
  }
  return {
    BottomSheetModal,
    BottomSheetView: ({ children }: Readonly<{ children: ReactNode }>) => children,
  };
});
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { MenuSheet } = await import('./menu-sheet.component');

const spies = { changed: vi.fn(), remove: vi.fn() };

function show(header?: ReactNode) {
  render(
    <I18nProvider locale="en">
      <KitProvider config={{ formFactor: 'phone', surfaces: 'dialog', sheet: MenuSheet }}>
        <Menu.Root label="Attic" onOpenChange={(open) => spies.changed(open)}>
          <Menu.Trigger />
          {header ? <Menu.Header>{header}</Menu.Header> : null}
          <Menu.Item onSelect={spies.remove}>Remove</Menu.Item>
          <Menu.Submenu label="Move to">
            <Menu.Item onSelect={() => undefined}>Cabin</Menu.Item>
          </Menu.Submenu>
        </Menu.Root>
      </KitProvider>
    </I18nProvider>,
  );
}

const drawer = () => screen.queryByRole('region', { name: 'drawer' });

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  spies.changed.mockClear();
  spies.remove.mockClear();
});

describe('a menu of the kit in the sheet of the phone', () => {
  it('rises with the menu, under its name', () => {
    show();
    const before = drawer();

    press('Attic');

    expect(before).toBeNull();
    expect(drawer()?.textContent).toContain('Attic');
    expect(spies.changed.mock.calls).toEqual([[true]]);
  });

  it('shows what the menu is about in place of its name', () => {
    show(<Text>attic.example</Text>);

    press('Attic');

    expect(screen.getByText('attic.example')).toBeTruthy();
    expect(screen.queryByText('Attic')).toBeNull();
  });

  it('closes the menu once a finger has slid it down', () => {
    show();
    press('Attic');

    press('slide down');

    expect(drawer()).toBeNull();
    expect(spies.changed.mock.calls).toEqual([[true], [false]]);
    expect(spies.remove).not.toHaveBeenCalled();
  });

  it('leaves with the line that was picked, which then acts', () => {
    show();
    press('Attic');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));

    expect(drawer()).toBeNull();
    expect(spies.changed.mock.calls).toEqual([[true], [false]]);
    expect(spies.remove).toHaveBeenCalledOnce();
  });

  it('goes back from a submenu by the button ahead of its name', () => {
    show();
    press('Attic');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to' }));
    const inside = [screen.queryByText('Move to') !== null, screen.queryByText('Remove')];

    press('common.back');

    expect(inside).toEqual([true, null]);
    expect(screen.getByRole('menuitem', { name: 'Remove' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'common.back' })).toBeNull();
  });
});
