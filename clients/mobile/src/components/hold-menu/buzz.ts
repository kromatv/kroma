import * as Haptics from 'expo-haptics';

/** The buzz Android gives a long press, where the system draws no menu that
 *  would give its own. */
export function buzz(): void {
  Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press).catch(() => undefined);
}
