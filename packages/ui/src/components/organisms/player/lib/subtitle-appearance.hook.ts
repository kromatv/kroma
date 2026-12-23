import { useCallback, useEffect, useState } from 'react';
import { type DeviceStore, useDeviceStore } from '#ui/lib/device/device-store';
import { migrateAppearance } from './stored-appearance';
import { DEFAULT_SUB_APPEARANCE, type SubtitleAppearance } from './subtitle-appearance';

const KEY = 'kroma.subtitleStyle';

function readStoredAppearance(store: DeviceStore | null): SubtitleAppearance | null {
  try {
    const raw = store?.getItem(KEY);
    return raw ? migrateAppearance(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function persistAppearance(next: SubtitleAppearance, store: DeviceStore | null): void {
  try {
    store?.setItem(KEY, JSON.stringify(next));
  } catch {}
}

/** Persisted subtitle appearance. SSR-safe: starts from defaults (matching the
 * server render), then hydrates from localStorage on the client. */
export function useSubtitleAppearance(): [
  SubtitleAppearance,
  (next: Partial<SubtitleAppearance>) => void,
] {
  const store = useDeviceStore();
  const [style, setStyle] = useState<SubtitleAppearance>(DEFAULT_SUB_APPEARANCE);

  useEffect(() => {
    const stored = readStoredAppearance(store);
    if (stored) {
      // oxlint-disable-next-line react-compiler/set-state-in-effect -- storage is read after mount only, so hydration matches the defaults.
      setStyle(stored);
    }
  }, [store]);

  const update = useCallback(
    (next: Partial<SubtitleAppearance>) => {
      setStyle((prev) => {
        const merged = { ...prev, ...next };
        persistAppearance(merged, store);
        return merged;
      });
    },
    [store],
  );

  return [style, update];
}
