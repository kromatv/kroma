import { useDevicePreferences } from './device-preferences';

import { LANG_NO_PREF, LANG_OFF, LOCALES, langKey, langOptions, localeLabel } from '@kromatv/core';
import { TIME_FORMAT_CHOICES, TIME_FORMAT_LABEL } from '@kromatv/core/react';
import type { Locale, MessageKey, Translate } from '@kromatv/i18n';
import { CLIP_MODE_LABEL, CLIP_MODES, useLocale, usePreviewClips, useSetLocale } from '@kromatv/ui';
import { useEffect, useState } from 'react';
import { getGpuRendering, setGpuRendering } from '#tv/shared/device/desktop-gpu';
import { isLinuxDesktopShell } from '#tv/shared/playback/engine';
import { availableEngines, ENGINE_LABEL_KEY, useEnginePref } from '#tv/shared/settings/engine-pref';
import {
  ALL_KEYBOARD_LAYOUTS,
  KEYBOARD_LAYOUT_LABEL_KEY,
} from '#tv/shared/settings/keyboard-layout-pref';
import { prefValue, useLangPrefs } from '#tv/shared/settings/lang-pref.hook';
import { useTimeFormatPref } from '#tv/shared/settings/time-format-pref.hook';
import { choiceItem, type SettingsItem, toggleItem } from './items';
import {
  ARTWORK_SCALE,
  type ArtworkQuality,
  type ReactivePref,
  useArtworkPref,
  useStoredPref,
} from './store';

export const localeSetting: SettingsItem = choiceItem({
  id: 'locale',
  level: 'account',
  label: 'common.language',
  icon: 'language',
  pick: 'language',
  options: () => LOCALES.map((l) => l.code),
  valueLabel: (code) => LOCALES.find((l) => l.code === code)?.labelKey ?? 'common.language',
  valueText: (t, code) => {
    const offered = LOCALES.find((l) => l.code === code);
    return offered ? localeLabel(t, offered) : t('common.language');
  },
  useValue: () => [useLocale(), useSetLocale()] as const,
});

export const timeFormatSetting: SettingsItem = choiceItem({
  id: 'timeFormat',
  level: 'account',
  label: 'timeFormat.title',
  icon: 'clock',
  options: () => TIME_FORMAT_CHOICES,
  valueLabel: (choice) => TIME_FORMAT_LABEL[choice],
  useValue: useTimeFormatPref,
});

export const audioLanguageSetting: SettingsItem = choiceItem({
  id: 'audioLanguage',
  level: 'account',
  label: 'account.audioLanguage',
  icon: 'volume',
  pick: 'list',
  summary: 'settings.audioSummary',
  options: (t, locale) => [LANG_NO_PREF, ...langCodes(t, locale)],
  valueLabel: langValueLabel,
  useValue: () => {
    const { audio, setAudio } = useLangPrefs();
    return [prefValue(audio), setAudio] as const;
  },
});

export const subtitleLanguageSetting: SettingsItem = choiceItem({
  id: 'subtitleLanguage',
  level: 'account',
  label: 'account.subtitleLanguage',
  icon: 'badge-cc',
  pick: 'list',
  summary: 'settings.subtitleSummary',
  options: (t, locale) => [LANG_NO_PREF, LANG_OFF, ...langCodes(t, locale)],
  valueLabel: langValueLabel,
  useValue: () => {
    const { subtitle, setSubtitle } = useLangPrefs();
    return [prefValue(subtitle), setSubtitle] as const;
  },
});

function langCodes(t: Translate, locale: Locale): string[] {
  return langOptions(t, locale).map((option) => option.code);
}

function langValueLabel(value: string): MessageKey {
  if (value === LANG_OFF) {
    return 'player.subtitlesOff';
  }
  return langKey(value) ?? 'account.noPreference';
}

export const keyboardLayoutSetting: SettingsItem = choiceItem({
  id: 'keyboardLayout',
  level: 'device',
  label: 'keyboardLayout.title',
  icon: 'keyboard',
  summary: 'settings.keyboardSummary',
  options: () => ALL_KEYBOARD_LAYOUTS,
  valueLabel: (v) => KEYBOARD_LAYOUT_LABEL_KEY[v],
  useValue: () => useStoredPref(useDevicePreferences().keyboard),
});

export const engineSetting: SettingsItem = choiceItem({
  id: 'playbackEngine',
  level: 'device',
  label: 'playbackEngine.title',
  icon: 'movie',
  options: availableEngines,
  valueLabel: (v) => ENGINE_LABEL_KEY[v],
  useValue: () => useStoredPref(useEnginePref()),
});

export const previewClipsSetting: SettingsItem = choiceItem({
  id: 'previewClips',
  level: 'device',
  label: 'settings.previewClips',
  icon: 'photo-video',
  flag: 'previewClips',
  options: () => CLIP_MODES,
  valueLabel: (mode) => CLIP_MODE_LABEL[mode],
  useValue: () => {
    const { mode, choose } = usePreviewClips();
    return [mode, choose] as const;
  },
});

export const gpuRenderingSetting: SettingsItem = toggleItem({
  id: 'gpuRendering',
  level: 'shell',
  label: 'profileMenu.gpuRendering',
  icon: 'cpu',
  available: isLinuxDesktopShell,
  useValue: () => {
    const [on, setOn] = useState(false);
    useEffect(() => {
      void getGpuRendering().then(setOn);
    }, []);
    const set = (next: boolean) => {
      setOn(next);
      void setGpuRendering(next);
    };
    return [on, set] as const;
  },
});

export const artworkSetting: SettingsItem = choiceItem({
  id: 'artworkQuality',
  level: 'device',
  label: 'artworkQuality.title',
  icon: 'photo',
  summary: 'settings.artworkSummary',
  options: () => Object.keys(ARTWORK_SCALE) as ArtworkQuality[],
  valueLabel: (v) => `artworkQuality.${v}` as MessageKey,
  useValue: () => useStoredPref(useArtworkPref()),
});

function useStoredToggle(pref: ReactivePref<'on' | 'off'>) {
  const [on, set] = useStoredPref(pref);
  return [on === 'on', (next: boolean) => set(next ? 'on' : 'off')] as const;
}

export const perfHudSetting: SettingsItem = toggleItem({
  id: 'perfHud',
  level: 'device',
  label: 'profileMenu.perfHud',
  icon: 'gauge',
  useValue: () => useStoredToggle(useDevicePreferences().perfHud),
});

export const castReceiverSetting: SettingsItem = toggleItem({
  id: 'castReceiver',
  level: 'device',
  label: 'settings.castReceiver',
  icon: 'cast',
  useValue: () => useStoredToggle(useDevicePreferences().castReceiver),
});

export const crashReportingSetting: SettingsItem = toggleItem({
  id: 'crashReporting',
  level: 'device',
  label: 'settings.crashReporting',
  icon: 'bug',
  useValue: () => useStoredToggle(useDevicePreferences().crashReporting),
});
