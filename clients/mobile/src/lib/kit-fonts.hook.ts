import { KIT_FONTS } from '@kromatv/ui/fonts';
import { useFonts } from 'expo-font';

/** Whether KROMA's typefaces are ready to draw with. A font that cannot be read
 *  settles it too: the app then opens in the system's own. */
export function useKitFonts(): 'loading' | 'settled' {
  const [loaded, error] = useFonts(KIT_FONTS);
  return loaded || error ? 'settled' : 'loading';
}
