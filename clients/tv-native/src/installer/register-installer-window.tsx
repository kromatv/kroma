import type { AppsPlace } from '@kromatv/tv/installer';
import { AppRegistry } from 'react-native';
import { InstallerWindow } from './installer-window.component';

// The component that the `installer` setting of a computer names in app.json.
const COMPONENT = 'installer';

/** Registers the installer of a computer that shows its apps in `place`. */
export function registerInstallerWindow(place: AppsPlace): void {
  AppRegistry.registerComponent(COMPONENT, () => () => <InstallerWindow place={place} />);
}
