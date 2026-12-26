import { I18nProvider } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen, wearsRing } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SettingsGroup } from '#tv/shared/settings/groups';
import { choiceItem, toggleItem } from '#tv/shared/settings/items';
import { TvNavProvider, TvOutlet, useNav } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import type { SettingsPane } from './panes';
import { SettingsPanes } from './settings-panes.component';
import { useSettingsPopup } from './settings-popups';

vi.mock('#tv/shared/providers/handoff-beacon', () => ({ useHandoffBeacon: () => null }));

const inputHost = createInputTestHost();

const toggle = (id: string, label: 'profileMenu.perfHud' | 'settings.blur') =>
  toggleItem({ id, level: 'device', label, icon: 'check', useValue: () => [false, () => {}] });

const audio = choiceItem({
  id: 'audioLanguage',
  level: 'account',
  label: 'account.audioLanguage',
  icon: 'volume',
  pick: 'list',
  options: () => ['en', 'fr', 'de'],
  valueLabel: () => 'account.noPreference',
  useValue: () => ['en', () => {}],
});

const group = (id: SettingsGroup['id'], item: ReturnType<typeof toggle>): SettingsPane => ({
  kind: 'group',
  group: { id, label: `settings.${id}`, icon: 'check', items: [item], summary: [] },
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function mount(run = vi.fn()) {
  const quit: SettingsPane = {
    kind: 'action',
    id: 'quitApp',
    icon: 'power',
    label: 'profileMenu.quitApp',
    description: 'settings.quitAppDesc',
    run,
  };
  const about: SettingsPane = {
    kind: 'panel',
    id: 'about',
    icon: 'info-circle',
    label: 'about.title',
    Panel: ({ entry }) => (
      <ListRow.Root focusHandle={entry} onPress={() => {}}>
        <ListRow.Label>Release notes</ListRow.Label>
      </ListRow.Root>
    ),
  };
  inputHost.render(
    onScreen(
      <I18nProvider locale="en">
        <TvNavProvider screens={{} as never}>
          <SettingsPanes
            header={null}
            sections={[
              [
                group('playback', toggle('hud', 'profileMenu.perfHud')),
                group('device', toggle('blur', 'settings.blur')),
                group('languages', audio),
              ],
              [quit, about],
            ]}
          />
        </TvNavProvider>
      </I18nProvider>,
      { remote: true },
    ),
  );
  return run;
}

const QUIT: SettingsPane = {
  kind: 'action',
  id: 'quitApp',
  icon: 'power',
  label: 'profileMenu.quitApp',
  description: 'settings.quitAppDesc',
  run: () => {},
};

function Popup() {
  useSettingsPopup(true);
  return null;
}

function Home() {
  const nav = useNav();
  return (
    <button type="button" onClick={() => nav.go('deviceSettings')}>
      Settings
    </button>
  );
}

function openFromHome(sections: SettingsPane[][]) {
  const Settings = () => <SettingsPanes header={null} sections={sections} />;
  inputHost.render(
    onScreen(
      <I18nProvider locale="en">
        <TvNavProvider screens={stubScreens({ profiles: Home, deviceSettings: Settings })}>
          <TvOutlet />
        </TvNavProvider>
      </I18nProvider>,
      { remote: true },
    ),
  );
  fireEvent.click(screen.getByText('Settings'));
}

describe('SettingsPanes', () => {
  it('previews the focused group on the right and enters it with Right', () => {
    mount();
    expect(screen.getByText('Performance overlay')).toBeTruthy();

    press('ArrowDown');
    expect(screen.queryByText('Performance overlay')).toBeNull();
    expect(screen.getByText('Background blur')).toBeTruthy();

    press('ArrowRight');
    expect(wearsRing(screen.getByRole('switch'))).toBe(true);
    press('ArrowLeft');
    expect(wearsRing(screen.getByRole('switch'))).toBe(false);
  });

  it('describes an action on the right and runs it on OK', () => {
    const run = mount();
    press('ArrowDown');
    press('ArrowDown');
    press('ArrowDown');
    expect(screen.getByText(/Closes KROMA/)).toBeTruthy();
    press('Enter');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('enters a group on OK, and Back returns to the group it came from', () => {
    mount();
    press('ArrowDown');
    press('Enter');
    expect(wearsRing(screen.getByRole('switch'))).toBe(true);

    press('Escape');
    expect(wearsRing(screen.getByRole('switch'))).toBe(false);
    expect(wearsRing(screen.getByRole('button', { name: /^Device/ }))).toBe(true);
  });

  it('closes an open picker on Back and stays on the screen', () => {
    mount();
    press('ArrowDown');
    press('ArrowDown');
    press('ArrowRight');
    press('Enter');
    expect(screen.getByRole('dialog')).toBeTruthy();

    press('Escape');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(wearsRing(screen.getByRole('button', { name: /^Preferred audio/ }))).toBe(true);
  });

  it('shows a panel on the right as its row takes focus, and Back returns to the row', () => {
    mount();
    for (let i = 0; i < 4; i += 1) {
      press('ArrowDown');
    }
    const notes = screen.getByRole('button', { name: 'Release notes' });
    expect(wearsRing(notes)).toBe(false);

    press('ArrowRight');
    expect(wearsRing(screen.getByRole('button', { name: 'Release notes' }))).toBe(true);

    press('Escape');
    expect(wearsRing(screen.getByRole('button', { name: /^About/ }))).toBe(true);
  });

  it('leaves the screen on Back from the left pane', () => {
    openFromHome([[QUIT]]);
    expect(screen.queryByText('Settings')).toBeNull();

    press('Escape');

    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('leaves the screen on Back when it has nothing to list', () => {
    openFromHome([[{ ...QUIT, available: () => false }]]);
    expect(screen.queryByText('Settings')).toBeNull();

    press('Escape');

    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('leaves Back to a popup open over it', () => {
    openFromHome([
      [{ kind: 'panel', id: 'about', icon: 'info-circle', label: 'about.title', Panel: Popup }],
    ]);

    press('Escape');

    expect(screen.queryByText('Settings')).toBeNull();
  });

  it('has a back button only over a screen to go back to', () => {
    openFromHome([[QUIT]]);

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('enters a group again after Back', () => {
    mount();
    press('ArrowRight');

    press('Escape');
    press('ArrowRight');

    expect(wearsRing(screen.getByRole('switch'))).toBe(true);
  });
});
