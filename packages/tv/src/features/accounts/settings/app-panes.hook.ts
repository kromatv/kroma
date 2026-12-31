import { canQuitApp, quitApp } from '#tv/shared/device/app-quit';
import { useLauncherBackend } from '#tv/shared/launcher/launcher';
import { AboutPanel } from './about-panel.component';
import { AppIconPanel } from './app-icon-panel.component';
import type { SettingsPane } from './panes';

const APP_ICON: SettingsPane = {
  kind: 'panel',
  id: 'appIcon',
  icon: 'sparkles',
  label: 'appIcon.title',
  Panel: AppIconPanel,
};

const ALWAYS: readonly SettingsPane[] = [
  { kind: 'panel', id: 'about', icon: 'info-circle', label: 'about.title', Panel: AboutPanel },
  {
    kind: 'action',
    id: 'quitApp',
    icon: 'power',
    label: 'profileMenu.quitApp',
    description: 'settings.quitAppDesc',
    available: canQuitApp,
    run: quitApp,
  },
];

/** The app's icon and Quit, each where the platform allows it, and About. */
export function useAppPanes(): readonly SettingsPane[] {
  return useLauncherBackend()?.AppIcons ? [APP_ICON, ...ALWAYS] : ALWAYS;
}
