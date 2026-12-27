import { requireOptionalNativeModule } from 'expo';

interface NativeLaunchScreen {
  takeLaunchScreen?: () => Promise<void>;
}

const app = requireOptionalNativeModule<NativeLaunchScreen>('GlFilm');

/**
 * Comes back once the app has its launch screen from Android, two seconds after it was asked for at most. A film
 * that is made ready before that can leave the whole app too low (docs/reference/android-splash-hand-over.md).
 * Ask before the launch screen is told to go. Other devices have nothing to wait for.
 */
export async function takeLaunchScreen(): Promise<void> {
  await app?.takeLaunchScreen?.();
}
