import { I18nManager } from 'react-native';

/** The language of the device's menus as a BCP 47 tag, or `null` when the system does not say. */
export function deviceLanguage(): string | null {
  return I18nManager.getConstants().localeIdentifier?.replaceAll('_', '-') ?? null;
}
