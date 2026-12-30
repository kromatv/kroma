import { BackHandler, Platform } from 'react-native';

const COMPUTERS: ReadonlySet<string> = new Set(['linux', 'macos', 'windows']);

/**
 * Whether the app offers a way to close it: on a computer, where a full screen
 * shows no window to close. Everywhere else the system closes its apps.
 */
export function canCloseApp(): boolean {
  return Platform.isTV && COMPUTERS.has(Platform.OS);
}

/** Closes the app. */
export function closeApp(): void {
  BackHandler.exitApp();
}
