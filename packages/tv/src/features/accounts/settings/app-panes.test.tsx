import { I18nProvider } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen, pressKey, wearsRing } from '@kromatv/ui/testing';
import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { type LauncherBackend, LauncherProvider } from '#tv/shared/launcher/launcher';
import { TvNavProvider } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { AppIconPanel } from './app-icon-panel.component';
import { useAppPanes } from './app-panes.hook';
import { SettingsPanes } from './settings-panes.component';

vi.mock('#tv/shared/providers/handoff-beacon', () => ({ useHandoffBeacon: () => null }));

const inputHost = createInputTestHost();

const LAUNCHER: LauncherBackend = { setContinueWatching: vi.fn(), setHomeChannel: vi.fn() };

const AppIcons: LauncherBackend['AppIcons'] = ({ entry }) => (
  <ListRow.Root focusHandle={entry} onPress={() => {}}>
    <ListRow.Label>Grumpy</ListRow.Label>
  </ListRow.Root>
);

function Panes() {
  return <SettingsPanes header={null} sections={[useAppPanes()]} />;
}

function open(launcher: LauncherBackend | null) {
  inputHost.render(
    onScreen(
      <I18nProvider locale="en">
        <LauncherProvider value={launcher}>
          <TvNavProvider screens={stubScreens()}>
            <Panes />
          </TvNavProvider>
        </LauncherProvider>
      </I18nProvider>,
      { remote: true },
    ),
  );
}

describe('the panes of the app', () => {
  it("lead to the app's icons, entered with Right", () => {
    open({ ...LAUNCHER, AppIcons });

    pressKey('ArrowRight');

    expect(wearsRing(screen.getByRole('button', { name: 'Grumpy' }))).toBe(true);
  });

  it('leave the icon out where the shell cannot change it', () => {
    open(LAUNCHER);

    expect(screen.queryByText('App icon')).toBeNull();
    expect(screen.getByRole('button', { name: /About/ })).toBeTruthy();
  });

  it('draw no icon on a television with no launcher', () => {
    const { container } = render(
      onScreen(
        <LauncherProvider value={null}>
          <AppIconPanel entry={createRef()} />
        </LauncherProvider>,
      ),
    );

    expect(container.textContent).toBe('');
  });
});
