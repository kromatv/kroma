import { I18nProvider } from '@kromatv/ui';
import { PRESS_GUARD_MS } from '@kromatv/ui/kit';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement, Fragment, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadOwner } from '#mobile/lib/downloads/store';
import { longPress } from '#mobile/lib/long-press.fixture';
import type { GateTile } from './profile-gate.component';

const phone = vi.hoisted(() => ({ everyone: new Array<{ owners: DownloadOwner[] }>() }));

vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, params?: object) =>
    params ? `${key} ${Object.values(params).join(' ')}` : key,
}));
vi.mock('#mobile/lib/downloads/downloads', () => ({
  useDownloads: () => ({ everyone: phone.everyone }),
}));
vi.mock('./onboarding-screen.component', () => ({
  OnboardingBox: ({ children }: { children: ReactNode }) => createElement(Fragment, null, children),
  OnboardingTitle: ({ title }: { title: string }) => title,
}));
vi.mock('./ui', () => ({ ErrorBanner: () => null }));

const { ProfileGate } = await import('./profile-gate.component');

const SERVER = 'https://attic.example';

const tile = (name: string, over: Partial<GateTile> = {}): GateTile => ({
  key: name,
  profile: { serverUrl: SERVER, userId: name },
  name,
  avatarUri: null,
  onPress: vi.fn(),
  ...over,
});

function show(...tiles: GateTile[]) {
  const onRemove = vi.fn();
  render(
    <I18nProvider locale="en">
      <ProfileGate
        tiles={tiles}
        disabled={false}
        error={null}
        onAdd={vi.fn()}
        onAddKids={vi.fn()}
        onRemove={onRemove}
      />
    </I18nProvider>,
  );
  return onRemove;
}

const profile = (name: RegExp) => screen.getByRole('button', { name });

function press(role: 'menuitem' | 'button', name: string) {
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + PRESS_GUARD_MS);
  fireEvent.click(screen.getByRole(role, { name }));
}

function askToRemove(name: RegExp) {
  longPress(profile(name));
  press('menuitem', 'common.remove');
}

beforeEach(() => {
  phone.everyone = [];
});

describe('the profile gate', () => {
  it('lays out every profile and both add tiles', () => {
    show(tile('Maxime'), tile('Léo'), tile('Ana'));

    for (const label of ['Maxime', 'Léo', 'Ana', 'profiles.add', 'admin.addKids']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });

  it('opens the profile tapped', () => {
    const maxime = tile('Maxime');
    show(maxime);

    fireEvent.click(screen.getByText('Maxime'));

    expect(maxime.onPress).toHaveBeenCalledTimes(1);
  });
});

describe('removing a profile', () => {
  it('is offered by a menu that recalls whose profile was held, and where it is', () => {
    const maxime = tile('Maxime', { caption: 'Attic' });
    show(maxime, tile('Léo'));

    longPress(profile(/Maxime/));

    const menu = within(screen.getByRole('menu', { name: 'Maxime' }));
    expect(menu.getByText('Maxime')).toBeTruthy();
    expect(menu.getByText('Attic')).toBeTruthy();
    expect(maxime.onPress).not.toHaveBeenCalled();
  });

  it('is asked about by name before anything is done', () => {
    const onRemove = show(tile('Maxime'), tile('Léo'));

    askToRemove(/Léo/);

    expect(screen.getByText('profiles.removeTitle Léo')).toBeTruthy();
    expect(screen.getByText('profiles.removeSub')).toBeTruthy();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('happens once confirmed, and closes the question', () => {
    const onRemove = show(tile('Maxime'), tile('Léo'));
    askToRemove(/Léo/);

    press('button', 'common.remove');

    expect(onRemove).toHaveBeenCalledExactlyOnceWith({ serverUrl: SERVER, userId: 'Léo' });
    expect(screen.queryByText('profiles.removeTitle Léo')).toBeNull();
  });

  it('leaves the profile alone when the question is turned down', () => {
    const onRemove = show(tile('Maxime'));
    askToRemove(/Maxime/);

    press('button', 'common.cancel');

    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.queryByText('profiles.removeTitle Maxime')).toBeNull();
  });

  it('says that the downloads stay when the profile has some, and only then', () => {
    phone.everyone = [{ owners: [{ serverUrl: SERVER, userId: 'Léo' }] }];
    show(tile('Maxime'), tile('Léo'));

    askToRemove(/Léo/);

    expect(screen.getByText('profiles.removeSub profiles.removeKeepsDownloads')).toBeTruthy();
  });

  it('is not offered by the tiles that add one', () => {
    show(tile('Maxime'));

    longPress(profile(/profiles\.add/));

    expect(screen.queryByRole('menu')).toBeNull();
  });
});
