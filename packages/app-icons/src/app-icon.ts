import { type NativeModule, requireOptionalNativeModule } from 'expo';
import { type AppIconId, FIRST_ICON, isAppIcon } from './icons.ts';

declare class AppIconNativeModule extends NativeModule {
  readonly canChange: boolean;
  read(): Promise<string | null>;
  show(icon: string | null): Promise<void>;
}

const native = requireOptionalNativeModule<AppIconNativeModule>('AppIcon');

/** Whether this device lets the app change its icon. A Mac running the iPhone app does not. */
export const canChangeAppIcon = native?.canChange === true;

/** The icon the system shows for the app. */
export async function readAppIcon(): Promise<AppIconId> {
  const icon = await native?.read();
  return icon && isAppIcon(icon) ? icon : FIRST_ICON;
}

/** Changes the icon the system shows for the app. Rejects when it refuses. */
export async function showAppIcon(icon: AppIconId): Promise<void> {
  await native?.show(icon === FIRST_ICON ? null : icon);
}
