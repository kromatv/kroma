import { z } from 'zod';
import { type Tizen, tizen } from '#tv/shared/preview/tizen';
import type { DeepLink } from '#tv/shared/preview/types';

// A launcher payload is written by the platform, not by KROMA, so both the
// bytes and the id inside them are bounded before either reaches a URL.
const MAX_PAYLOAD_LEN = 8192;
const MAX_ID_LEN = 128;

const Link = z.object({
  type: z.enum(['movie', 'show']),
  id: z.string().nonempty().max(MAX_ID_LEN),
});

// Tizen delivers `action_data` either verbatim or wrapped as
// `{"values": "<uri-encoded JSON>"}`; handle both.
const Wrapped = z.object({ values: z.string() });

function unwrapped(payload: unknown): unknown {
  const wrapped = Wrapped.safeParse(payload);
  return wrapped.success ? JSON.parse(decodeURIComponent(wrapped.data.values)) : null;
}

function parsePayload(raw: string): DeepLink | null {
  if (raw.length > MAX_PAYLOAD_LEN) {
    return null;
  }
  const payload: unknown = JSON.parse(raw);
  const direct = Link.safeParse(payload);
  return direct.success ? direct.data : (Link.safeParse(unwrapped(payload)).data ?? null);
}

/** The preview tile that launched the app or re-targeted it last, or null when
 * the platform names none this app can open. */
export function readTizenLink(platform: Tizen): DeepLink | null {
  try {
    const request = platform.application.getCurrentApplication().getRequestedAppControl();
    const payload = request?.appControl.data.find(({ key }) => key === 'PAYLOAD')?.value?.[0];
    return payload ? parsePayload(payload) : null;
  } catch {
    return null;
  }
}

/** Calls `onLink` each time a preview tile re-targets the app while it runs.
 * Nothing happens on another platform. Returns what stops it. */
export function onTizenLink(onLink: (link: DeepLink) => void): () => void {
  const platform = tizen();
  // Testing `window` alone would not detect the WebView shell: React Native
  // defines `window` as an alias of `global`, without `addEventListener`.
  if (!platform || typeof globalThis.window?.addEventListener !== 'function') {
    return () => undefined;
  }
  const retargeted = () => {
    const link = readTizenLink(platform);
    if (link) {
      onLink(link);
    }
  };
  window.addEventListener('appcontrol', retargeted);
  return () => window.removeEventListener('appcontrol', retargeted);
}
