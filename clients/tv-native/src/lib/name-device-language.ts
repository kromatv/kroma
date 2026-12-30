import { deviceLanguage } from './device-language';

/** Gives `navigator` the language of the device, as a browser's has: React Native's names none, and
 *  the app would start in English everywhere. Call it before the first screen. */
export function nameDeviceLanguage(): void {
  const value = deviceLanguage();
  if (value) {
    Object.defineProperty(navigator, 'language', { value, configurable: true });
  }
}
