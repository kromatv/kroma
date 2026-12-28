import { I18nProvider } from '@kromatv/ui';
import { PRESS_GUARD_MS } from '@kromatv/ui/kit';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { longPress } from '#mobile/lib/long-press.fixture';
import type { SavedServersProps } from './saved-servers.component';

interface SwipeableProps {
  renderRightActions: (swiped: { value: number }) => ReactNode;
  children: ReactNode;
}

vi.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  default: ({ renderRightActions, children }: Readonly<SwipeableProps>) => (
    <>
      {children}
      <section aria-label="swiped">{renderRightActions({ value: 1 })}</section>
    </>
  ),
}));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, params?: object) =>
    params ? `${key} ${Object.values(params).join(' ')}` : key,
}));

const { SavedServers } = await import('./saved-servers.component');

const ATTIC = { url: 'https://attic.example', name: 'Attic', host: 'attic.example' };
const CABIN = { url: 'https://cabin.example', name: 'cabin.example', host: 'cabin.example' };

function show(over: Partial<SavedServersProps> = {}) {
  const onPick = vi.fn();
  const onRemove = vi.fn();
  const saved = [
    { ...ATTIC, offline: false },
    { ...CABIN, offline: true },
  ];
  render(
    <I18nProvider locale="en">
      <SavedServers saved={saved} busy={null} onPick={onPick} onRemove={onRemove} {...over} />
    </I18nProvider>,
  );
  return { onPick, onRemove };
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

function answer(name: string) {
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + PRESS_GUARD_MS);
  press(name);
}

describe('the servers the phone remembers', () => {
  it('say where each one is, once, and which is out of reach', () => {
    show();

    expect(screen.getByRole('button', { name: 'Attic, attic.example' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'cabin.example, profiles.serverOffline' }),
    ).toBeTruthy();
  });

  it('hand over the one picked, out of reach or not', () => {
    const { onPick } = show();

    press(/^cabin\.example/);

    expect(onPick).toHaveBeenCalledExactlyOnceWith({ ...CABIN, offline: true });
  });

  it('take no other press while one is being asked', () => {
    const { onPick } = show({ busy: CABIN.url });

    press(/^Attic/);

    expect(onPick).not.toHaveBeenCalled();
  });
});

describe('removing a server', () => {
  it('is offered by the edit button of the list, and asked about first', () => {
    const { onPick, onRemove } = show();
    press('common.edit');

    press('connect.removeServer Attic');

    expect(screen.getByText('connect.removeServerTitle Attic')).toBeTruthy();
    expect(onRemove).not.toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('happens once confirmed, and closes the question', () => {
    const { onRemove } = show();
    press('common.edit');
    press('connect.removeServer Attic');

    answer('common.remove');

    expect(onRemove).toHaveBeenCalledExactlyOnceWith(ATTIC.url);
    expect(screen.queryByText('connect.removeServerTitle Attic')).toBeNull();
  });

  it('leaves the server alone when the question is turned down', () => {
    const { onRemove } = show();
    press('common.edit');
    press('connect.removeServer Attic');

    answer('common.cancel');

    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.queryByText('connect.removeServerTitle Attic')).toBeNull();
  });

  it('ends with the same button, and the servers can be picked again', () => {
    const { onPick } = show();
    press('common.edit');

    press('common.done');
    press(/^Attic/);

    expect(onPick).toHaveBeenCalledExactlyOnceWith({ ...ATTIC, offline: false });
  });

  it('is asked about by a swipe', () => {
    show();
    const [attic] = screen.getAllByRole('region', { name: 'swiped' });

    fireEvent.click(within(attic).getByRole('button', { name: 'common.remove' }));

    expect(screen.getByText('connect.removeServerTitle Attic')).toBeTruthy();
  });

  it('is offered by a menu that recalls which server it is about', () => {
    show();

    longPress(screen.getByRole('button', { name: /^Attic/ }));

    const menu = within(screen.getByRole('menu', { name: 'Attic' }));
    expect(menu.getByText('attic.example')).toBeTruthy();
  });

  it('is asked about by a long press, which does not pick the server', () => {
    const { onPick } = show();

    longPress(screen.getByRole('button', { name: /^cabin\.example/ }));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + PRESS_GUARD_MS);
    fireEvent.click(screen.getByRole('menuitem', { name: 'common.remove' }));

    expect(screen.getByText('connect.removeServerTitle cabin.example')).toBeTruthy();
    expect(onPick).not.toHaveBeenCalled();
  });
});
