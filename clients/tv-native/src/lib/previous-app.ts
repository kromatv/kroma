import { File, Paths } from 'expo-file-system';
import { z } from 'zod';

const Entries = z.record(z.string(), z.string());

/**
 * Takes over what the desktop app this one replaces stored on this computer
 * (clients/desktop/src/keep-store.ts), or answers null where there was none.
 */
export async function takePreviousAppEntries(): Promise<Record<string, string> | null> {
  try {
    const file = new File(Paths.document, '..', '..', 'tv.kroma.desktop', 'page-store.json');
    if (!file.exists) {
      return null;
    }
    const entries = Entries.parse(JSON.parse(await file.text()));
    file.delete();
    return entries;
  } catch {
    return null;
  }
}
