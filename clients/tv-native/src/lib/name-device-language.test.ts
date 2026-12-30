import { detectLocale } from '@kromatv/core';
import { I18nManager } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceLanguage as appleLanguage } from './device-language.ios';
import { nameDeviceLanguage } from './name-device-language';

function menusIn(localeIdentifier: string | null) {
  const constants = { isRTL: false, doLeftAndRightSwapInRTL: true, localeIdentifier };
  vi.spyOn(I18nManager, 'getConstants').mockReturnValue(constants);
}

describe('the language a native app starts in', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { product: 'ReactNative' });
  });

  it.each([
    ['fr_CH', 'fr'],
    ['pt_BR', 'pt'],
    ['zh_CN_#Hans', 'zh-Hans'],
  ])('is the one of the menus in %s', (identifier, locale) => {
    menusIn(identifier);

    nameDeviceLanguage();

    expect(detectLocale()).toBe(locale);
  });

  it('is English for menus in a language KROMA does not speak', () => {
    menusIn('nl_NL');

    nameDeviceLanguage();

    expect(detectLocale()).toBe('en');
  });

  it('is English on a system that names no language', () => {
    menusIn(null);

    nameDeviceLanguage();

    expect(navigator.language).toBeUndefined();
    expect(detectLocale()).toBe('en');
  });

  it('is read from the formats of an Apple TV, whose React Native names none', () => {
    const locale = new Intl.DateTimeFormat().resolvedOptions().locale;

    expect(appleLanguage()).toBe(locale);
  });
});
