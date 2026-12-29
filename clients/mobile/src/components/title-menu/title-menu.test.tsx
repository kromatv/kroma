import type { TileHold } from '@kromatv/app';
import { ItemId } from '@kromatv/client/media';
import {
  type HeldAreaProps,
  type HeldGroup,
  type HeldLinesProps,
  type KitConfig,
  KitProvider,
  type SlidingSheetProps,
} from '@kromatv/ui/kit';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuickAction, QuickActions } from './quick-actions.hook';
import type { PhoneTitleMenuProps } from './title-menu-props';

const spies = vi.hoisted(() => ({ ran: vi.fn(), asked: vi.fn(), buzz: vi.fn(), listed: vi.fn() }));

const action = (id: string): QuickAction => ({
  id,
  label: `say ${id}`,
  icon: 'flag',
  run: () => spies.ran(id),
});

const FILM: QuickActions = {
  lead: action('play'),
  rating: [action('not-for-me'), action('like'), action('love')],
  reaction: 'like',
  marks: [action('list'), action('watched')],
  report: action('report'),
};

const actions = vi.hoisted((): { current: unknown } => ({ current: null }));

vi.mock('./quick-actions.hook', () => ({
  useQuickActions: ({ name }: { name: string }) => {
    spies.asked(name);
    return actions.current;
  },
}));

const { TitleMenu } = await import('./title-menu.component');

function Sheet({ open, title, children, onGone }: Readonly<SlidingSheetProps>) {
  return (
    <section aria-label={open ? title : 'leaving'}>
      {children}
      <button type="button" onClick={onGone}>
        is gone
      </button>
    </section>
  );
}

const systemMenu = {
  Area: ({ lift, children }: Readonly<HeldAreaProps>) => <div data-lift={lift}>{children}</div>,
  Lines: ({ groups, onPick }: Readonly<HeldLinesProps>) => {
    spies.listed(groups);
    return groups
      .flatMap(({ lines }) => lines)
      .map(({ id, label }) => (
        <button key={id} type="button" onClick={() => onPick(id)}>
          {label}
        </button>
      ));
  },
  delay: 150,
};

const SHEET: KitConfig = {
  surfaces: 'dialog',
  formFactor: 'phone',
  sheet: Sheet,
  buzz: spies.buzz,
};
const SYSTEM: KitConfig = { ...SHEET, heldMenu: systemMenu };

const DUNE = { kind: 'movie', id: ItemId.parse('itm_1'), name: 'Dune' } as const;

function draw(config: KitConfig, lift?: PhoneTitleMenuProps['lift']) {
  const handed: (TileHold | undefined)[] = [];
  render(
    <KitProvider config={config}>
      <TitleMenu title={DUNE} lift={lift}>
        {(hold) => {
          handed.push(hold);
          return <p>Dune poster</p>;
        }}
      </TitleMenu>
    </KitProvider>,
  );
  const hold = () => act(() => handed.at(-1)?.onLongPress());
  return { hold, delay: () => handed.at(-1)?.delayLongPress };
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const labels = (role: string) => screen.getAllByRole(role).map((row) => row.textContent);

const listed = (): readonly HeldGroup[] => spies.listed.mock.lastCall?.[0] ?? [];

beforeEach(() => {
  actions.current = FILM;
  for (const spy of Object.values(spies)) {
    spy.mockClear();
  }
});

describe('a tile held on a phone whose system has no context menu', () => {
  it('asks nothing of its title until it is held', () => {
    draw(SHEET);

    expect(screen.getByText('Dune poster')).toBeTruthy();
    expect(spies.asked).not.toHaveBeenCalled();
  });

  it('buzzes and opens the sheet of its title, its actions in the order of the menu', () => {
    const { hold } = draw(SHEET);

    hold();

    expect(spies.buzz).toHaveBeenCalledOnce();
    expect(screen.getByRole('region', { name: 'Dune' })).toBeTruthy();
    expect(labels('menuitem')).toEqual(['say play', 'say list', 'say watched', 'say report']);
    expect(labels('menuitemradio')).toEqual(['say not-for-me', 'say like', 'say love']);
  });

  it('says which reaction the viewer gave', () => {
    const { hold } = draw(SHEET);

    hold();

    const given = screen.getByRole('menuitemradio', { checked: true });
    expect(given.textContent).toBe('say like');
  });

  it.each([
    ['menuitem', 'list'],
    ['menuitemradio', 'love'],
    ['menuitemradio', 'like'],
  ])('runs the %s %s once the sheet is gone', (role, id) => {
    const { hold } = draw(SHEET);
    hold();

    fireEvent.click(screen.getByRole(role, { name: `say ${id}` }));
    const early = spies.ran.mock.calls.length;
    click('is gone');

    expect(early).toBe(0);
    expect(spies.ran).toHaveBeenCalledExactlyOnceWith(id);
  });

  it.each([
    ['a title the viewer can rate', FILM, 3],
    ['one that takes no reaction', { ...FILM, rating: [], reaction: null }, 2],
  ])('sets the groups of %s apart with one rule each, on a wide window', (_what, held, rules) => {
    actions.current = held;
    const { hold } = draw({ ...SHEET, designWidth: 1440 });

    hold();

    const dialog = screen.getByRole('dialog', { name: 'Dune' });
    expect(within(dialog).getAllByRole('separator')).toHaveLength(rules);
    expect(within(dialog).queryAllByRole('menuitemradio')).toHaveLength(held.rating.length);
  });
});

describe('a tile the system lifts into its own menu', () => {
  it('asks nothing of its title until it is held, and ends a tap where the lift begins', () => {
    const { delay } = draw(SYSTEM);

    expect(delay()).toBe(150);
    expect(spies.asked).not.toHaveBeenCalled();
  });

  it.each([
    ['on the ground of the page', undefined, 'page'],
    ['on the card of its row, when it asks for one', 'card', 'card'],
  ] as const)('is lifted %s', (_how, lift, told) => {
    draw(SYSTEM, lift);

    expect(screen.getByText('Dune poster').parentElement?.dataset.lift).toBe(told);
  });

  it('lists its actions in groups, the reactions side by side', () => {
    const { hold } = draw(SYSTEM);

    hold();

    expect(listed().map(({ row, lines }) => [row, lines.map(({ label }) => label)])).toEqual([
      [false, ['say play']],
      [true, ['say not-for-me', 'say like', 'say love']],
      [false, ['say list', 'say watched']],
      [false, ['say report']],
    ]);
  });

  it.each(['play', 'love', 'report'])('runs %s once picked', (id) => {
    const { hold } = draw(SYSTEM);
    hold();

    click(`say ${id}`);

    expect(spies.ran).toHaveBeenCalledExactlyOnceWith(id);
  });
});
