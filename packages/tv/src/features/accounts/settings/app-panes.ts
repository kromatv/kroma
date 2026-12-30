import { canCloseApp, closeApp } from '@kromatv/ui/kit';
import { AboutPanel } from './about-panel.component';
import type { SettingsPane } from './panes';

/** About and, on a computer, Quit. */
export const appPanes: readonly SettingsPane[] = [
  { kind: 'panel', id: 'about', icon: 'info-circle', label: 'about.title', Panel: AboutPanel },
  {
    kind: 'action',
    id: 'quitApp',
    icon: 'power',
    label: 'profileMenu.quitApp',
    description: 'settings.quitAppDesc',
    available: canCloseApp,
    run: closeApp,
  },
];
