// Android TV only: tvOS gives an app no audio input.

import type { VoiceSearchBackend, VoiceSessionProps } from '@kromatv/tv';
import { useEffect, useRef } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { VoiceSearch } from '../../modules/voice-search';

function recogniserAvailable(): boolean {
  try {
    return VoiceSearch?.isAvailable() ?? false;
  } catch {
    return false;
  }
}

const RECOGNISER_READY = Platform.OS === 'android' && recogniserAvailable();

function ListenSession({ onText, onDone, locale }: Readonly<VoiceSessionProps>) {
  // The screen draws again on every partial result, which must not start a new session on each
  // word.
  const handlers = useRef({ onText, onDone });
  useEffect(() => {
    handlers.current = { onText, onDone };
  });

  useEffect(() => {
    const mod = VoiceSearch;
    if (!mod) {
      handlers.current.onDone();
      return undefined;
    }
    let live = true;
    const finish = () => {
      if (!live) {
        return;
      }
      live = false;
      handlers.current.onDone();
    };
    const subs = [
      mod.addListener('partial', ({ text }) => handlers.current.onText(text)),
      mod.addListener('result', ({ text }) => {
        if (text) {
          handlers.current.onText(text);
        }
        finish();
      }),
      // Nothing heard, no network or no permission: a panel must not pulse for ever.
      mod.addListener('error', finish),
    ];

    void (async () => {
      // RECORD_AUDIO is a runtime permission even on a television.
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      ).catch(() => null);
      if (!live) {
        return;
      }
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        finish();
        return;
      }
      try {
        await mod.start(locale);
      } catch {
        finish();
      }
    })();

    return () => {
      live = false;
      for (const sub of subs) {
        sub.remove();
      }
      void mod.cancel().catch(() => {});
    };
  }, [locale]);

  return null;
}

const androidVoiceSearch: VoiceSearchBackend = {
  available: () => RECOGNISER_READY,
  Session: ListenSession,
};

/** Null on a platform with no microphone to offer, which is what removes the mic button. */
export const nativeVoiceSearch: VoiceSearchBackend | null =
  Platform.OS === 'android' ? androidVoiceSearch : null;

/** The remote's push-to-talk key: only a Samsung remote has one, so here it does nothing. */
export const useVoiceKey: (onHold: () => void) => void = () => undefined;
