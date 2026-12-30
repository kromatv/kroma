import { File, Paths } from 'expo-file-system';
import { z } from 'zod';

const Entries = z.record(z.string(), z.string());

/**
 * Takes over what the desktop app this one replaces stored on this computer,
 * or answers null where there was none. That app wrote the file up to 0.1.41.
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
