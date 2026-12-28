import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { ListRow } from '#ui/components/molecules/list-row';
import { Dialog } from '#ui/components/organisms/dialog';
import { type KitConfig, KitProvider } from '#ui/configure';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import type { SlidingSheetProps } from '#ui/lib/surface/sliding-sheet';
import { createInputTestHost } from '#ui/testing-input';
import { Menu, type MenuRootProps } from './menu.component';

const { render } = createInputTestHost();

const spies = { play: vi.fn(), move: vi.fn(), remove: vi.fn(), sort: vi.fn() };

function AppSheet({ open, title, header, onBack, ...sheet }: Readonly<SlidingSheetProps>) {
  return (
    <section aria-label={open ? `sheet: ${title}` : 'leaving'}>
      <header>{header}</header>
      {sheet.children}
      {onBack ? (
        <button type="button" onClick={onBack}>
          back
        </button>
      ) : null}
      <button type="button" onClick={sheet.onClose}>
        slide away
      </button>
      <button type="button" onClick={sheet.onGone}>
        is gone
      </button>
    </section>
  );
}

const PHONE: KitConfig = { surfaces: 'dialog', formFactor: 'phone', sheet: AppSheet };

function Film(root: Readonly<Partial<MenuRootProps>>) {
  return (
    <Menu.Root label="Heat" {...root}>
      <Menu.Trigger />
      <Menu.Region asChild>
        <ListRow.Root>
          <ListRow.Label>Heat, 1995</ListRow.Label>
        </ListRow.Root>
      </Menu.Region>
      <Menu.Header>
        <Text>2 h 50</Text>
      </Menu.Header>
      <Menu.Item icon="player-play" onSelect={spies.play}>
        Play
      </Menu.Item>
      <Menu.Submenu label="Move to">
        <Menu.Item onSelect={spies.move}>Classics</Menu.Item>
      </Menu.Submenu>
      <Menu.Separator />
      <Menu.Item icon="trash" tone="danger" onSelect={spies.remove}>
        Remove
      </Menu.Item>
    </Menu.Root>
  );
}

function Shown(root: Readonly<Partial<MenuRootProps>>) {
  return (
    <Menu.Root label="Shown" defaultOpen {...root}>
      <Menu.Trigger />
      <Menu.Group defaultValue="new">
        <Menu.GroupLabel>Order</Menu.GroupLabel>
        <Menu.Item value="new" onSelect={spies.sort}>
          Newest
        </Menu.Item>
        <Menu.Item value="old">Oldest</Menu.Item>
      </Menu.Group>
      <Menu.Group multiple>
        <Menu.Item value="seen" onSelect={spies.sort}>
          Seen
        </Menu.Item>
      </Menu.Group>
    </Menu.Root>
  );
}

const show = (menu = <Film defaultOpen />, config = PHONE) =>
  render(<KitProvider config={config}>{menu}</KitProvider>);

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const pick = (name: string) => fireEvent.click(screen.getByRole('menuitem', { name }));

const sheet = (title: string) => screen.queryByRole('region', { name: `sheet: ${title}` });

const linesNow = () => screen.getAllByRole('menuitem').map((entry) => entry.textContent);

const endOf = (line: HTMLElement) => line.lastElementChild?.lastElementChild;

const cardOf = (name: string) => screen.getByRole('menuitem', { name }).parentElement;

beforeEach(() => {
  for (const spy of Object.values(spies)) {
    spy.mockClear();
  }
});

describe('a menu on a phone whose app has a sheet', () => {
  it('opens in it, from a button as from a held row', () => {
    show(<Film />);

    click('Heat');

    expect(sheet('Heat')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('heads the sheet with its header, and leaves it out of the lines', () => {
    show();

    const head = within(screen.getByRole('banner'));

    expect(head.getByText('2 h 50')).toBeTruthy();
    expect(screen.getAllByText('2 h 50')).toHaveLength(1);
  });

  it('leaves the head to the title where it has no header', () => {
    show(<Shown />);

    expect(sheet('Shown')).toBeTruthy();
    expect(screen.getByRole('banner').childElementCount).toBe(0);
  });

  it('starts another card after a separator, with no line between them', () => {
    show();
    const card = cardOf('Play');

    expect(cardOf('Move to')).toBe(card);
    expect(cardOf('Remove')).not.toBe(card);
    expect(card?.parentElement?.childElementCount).toBe(2);
  });

  it('draws its lines as the rows of a list: a glyph, a chevron to a submenu, red to remove', () => {
    show();

    const glyphs = ['Play', 'Move to', 'Remove'].map(
      (name) => screen.getByRole('menuitem', { name }).querySelectorAll('svg').length,
    );
    const ink = getComputedStyle(screen.getByText('Remove')).color;

    expect(glyphs).toEqual([1, 1, 1]);
    expect([ink, getComputedStyle(screen.getByText('Play')).color]).toEqual([
      'var(--kroma-danger)',
      'var(--kroma-text)',
    ]);
  });

  it('shows an empty box where several can be chosen, and nothing where one can', () => {
    show(<Shown />);

    const several = endOf(screen.getByRole('menuitemcheckbox', { name: 'Seen' }));
    const one = endOf(screen.getByRole('menuitemradio', { name: 'Oldest' }));

    expect([several?.childElementCount, one?.childElementCount]).toEqual([1, 0]);
  });

  it('draws a line the app composed as it is, under the name it was given', () => {
    show(
      <Menu.Root label="Films" defaultOpen>
        <Menu.Group defaultValue="heat">
          <Menu.Item value="heat" label="Heat, 1995">
            <Text>Heat</Text>
          </Menu.Item>
        </Menu.Group>
      </Menu.Root>,
    );

    const line = screen.getByRole('menuitemradio', { name: 'Heat, 1995' });

    expect(line.textContent).toBe('Heat');
    expect(line.querySelector('svg')).toBeNull();
  });

  it.each([
    ['the sheet', AppSheet],
    ['the dialog', undefined],
  ])('takes no press on a line of %s that is disabled', (_, surface) => {
    show(
      <Menu.Root label="Films" defaultOpen>
        <Menu.Item disabled onSelect={spies.play}>
          Play
        </Menu.Item>
        <Menu.Submenu label="Move to" disabled>
          <Menu.Item onSelect={spies.move}>Classics</Menu.Item>
        </Menu.Submenu>
      </Menu.Root>,
      { ...PHONE, sheet: surface },
    );

    pick('Play');
    pick('Move to');

    expect(screen.getByRole('menuitem', { name: 'Play' }).ariaDisabled).toBe('true');
    expect(linesNow()).toEqual(['Play', 'Move to']);
    expect(spies.play).not.toHaveBeenCalled();
  });

  it('names a group over its card and marks what is chosen in it', () => {
    show(<Shown />);

    const group = within(screen.getByRole('group', { name: 'Order' }));
    const marks = group
      .getAllByRole('menuitemradio')
      .map((entry) => [entry.getAttribute('aria-checked'), entry.querySelectorAll('svg').length]);

    expect(marks).toEqual([
      ['true', 1],
      ['false', 0],
    ]);
  });

  it('stays a dialog where a remote drives it', () => {
    show(
      <FocusScope>
        <Film defaultOpen />
      </FocusScope>,
    );

    expect(sheet('Heat')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Heat' })).toBeTruthy();
  });

  it('stays a dialog over another one, which the sheet would open behind', () => {
    show(
      <Dialog.Root open title="Films" onClose={() => undefined}>
        <Film defaultOpen />
      </Dialog.Root>,
    );

    expect(sheet('Heat')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Heat' })).toBeTruthy();
  });

  it('closes at once from a submenu of that dialog under a pointer', () => {
    const changed = vi.fn();
    show(<Film defaultOpen onOpenChange={changed} />, { ...PHONE, sheet: undefined });
    pick('Move to');

    fireEvent.pointerDown(document.body);
    click('Close');

    expect(changed).toHaveBeenCalledExactlyOnceWith(
      false,
      expect.objectContaining({ reason: 'outside' }),
    );
  });

  it('stays a dialog on a wide window', () => {
    show(<Film defaultOpen />, { ...PHONE, designWidth: 1440 });

    expect(sheet('Heat')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Heat' })).toBeTruthy();
  });
});

describe('picking a line of the sheet', () => {
  it('closes it at once, and acts once nothing of it is left', () => {
    show();

    pick('Remove');
    const before = spies.remove.mock.calls.length;
    click('is gone');

    expect(sheet('Heat')).toBeNull();
    expect(before).toBe(0);
    expect(spies.remove).toHaveBeenCalledOnce();
  });

  it('acts once, however often the sheet says it is gone', () => {
    show();
    pick('Play');

    click('is gone');
    click('is gone');

    expect(spies.play).toHaveBeenCalledOnce();
  });

  it('acts at once where the menu refuses to close', () => {
    show(<Film defaultOpen onOpenChange={(_open, details) => details.cancel()} />);

    pick('Play');

    expect(sheet('Heat')).toBeTruthy();
    expect(spies.play).toHaveBeenCalledOnce();
  });

  it('acts at once and stays for a choice of several', () => {
    show(<Shown />);

    const seen = screen.getByRole('menuitemcheckbox', { name: 'Seen' });
    fireEvent.click(seen);

    expect(sheet('Shown')).toBeTruthy();
    expect(spies.sort).toHaveBeenCalledOnce();
    expect(seen.ariaChecked).toBe('true');
  });

  it('acts at once again when the menu it left is opened a second time', () => {
    show(<Shown />);
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Oldest' }));
    click('is gone');
    click('Shown');

    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Seen' }));

    expect(spies.sort).toHaveBeenCalledOnce();
  });

  it('does nothing when the sheet is slid away', () => {
    const changed = vi.fn();
    show(<Film defaultOpen onOpenChange={changed} />);

    click('slide away');
    click('is gone');

    expect(changed).toHaveBeenCalledExactlyOnceWith(
      false,
      expect.objectContaining({ reason: 'outside' }),
    );
    expect([spies.play, spies.remove].flatMap((spy) => spy.mock.calls)).toEqual([]);
  });
});

describe('a submenu in the sheet', () => {
  it('takes its place under its own name, with a way back', () => {
    show();
    const start = screen.queryByRole('button', { name: 'back' });

    pick('Move to');
    const inside = [sheet('Move to') !== null, linesNow()];
    click('back');

    expect(start).toBeNull();
    expect(inside).toEqual([true, ['Classics']]);
    expect([sheet('Heat') !== null, linesNow()]).toEqual([true, ['Play', 'Move to', 'Remove']]);
  });

  it('is slid away with the whole menu, which opens at its start the next time', () => {
    show();
    pick('Move to');

    click('slide away');
    const leaving = linesNow();
    click('Heat');

    expect(leaving).toEqual(['Classics']);
    expect(screen.getByRole('menuitem', { name: 'Play' })).toBeTruthy();
  });
});
