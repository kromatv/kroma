import { type NativeModule, requireOptionalNativeModule } from 'expo';

declare class PhoneBackupNativeModule extends NativeModule {
  leaveOut(uris: readonly string[]): Promise<void>;
}

const native = requireOptionalNativeModule<PhoneBackupNativeModule>('PhoneBackup');

/** Leaves these files out of the iPhone's backup, to iCloud or to a computer. One
 *  that is not there is passed over, and nothing happens on a build without the
 *  native half. */
export async function leaveOutOfBackup(uris: readonly string[]): Promise<void> {
  await native?.leaveOut(uris).catch(() => undefined);
}
