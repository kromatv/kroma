// `loadSession()` is synchronous, so one JSON file is read at boot and served from memory.

import type { SessionStorage } from '@kromatv/client';
import { Directory, File, Paths } from 'expo-file-system';
import { takePreviousAppEntries } from './previous-app';

const FILE_NAME = 'kroma-session.json';

const LOCATIONS = [
  { name: 'document', dir: () => Paths.document },
  { name: 'cache', dir: () => Paths.cache },
] as const;

function handleIn(base: Directory): File {
  const dir = new Directory(base, 'kroma');
  if (!dir.exists) {
    dir.create({ intermediates: true });
  }
  return new File(dir, FILE_NAME);
}

// By writing: on an Apple TV `exists` says yes where the bytes never land.
function pickLocation(): File | null {
  for (const location of LOCATIONS) {
    try {
      const file = handleIn(location.dir());
      if (!file.exists) {
        file.writeSync('{}');
      }
      if (file.exists) {
        return file;
      }
    } catch {
      // A device that refuses every location keeps the in-memory store.
    }
  }
  return null;
}

class DeviceStore implements SessionStorage {
  constructor(private readonly target: File | null) {}
  private data: Record<string, string> = {};

  getItem(key: string): string | null {
    return this.data[key] ?? null;
  }

  setItem(key: string, value: string): void {
    this.data[key] = value;
    this.flush();
  }

  removeItem(key: string): void {
    delete this.data[key];
    this.flush();
  }

  load(raw: string): void {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        this.data = parsed as Record<string, string>;
      }
    } catch {
      // A truncated or hand-edited file must not stop the app from starting.
    }
  }

  isEmpty(): boolean {
    return Object.keys(this.data).length === 0;
  }

  startFrom(entries: Record<string, string>): void {
    this.data = entries;
    this.flush();
  }

  private flush(): void {
    if (!this.target) {
      return;
    }
    try {
      this.target.writeSync(JSON.stringify(this.data));
    } catch (cause) {
      // Costs the next launch only, so it must not throw.
      console.warn('[kroma] session store write failed:', cause);
    }
  }
}

/** Await this before rendering the app: `loadSession()` runs during the first
 * render, so a session that arrives later is a profile picker the user has
 * already been shown. */
export async function hydrateSessionStorage(): Promise<DeviceStore> {
  let target: File | null = null;
  let raw: string | null = null;
  try {
    target = pickLocation();
    if (target?.exists) {
      raw = await target.text();
    }
  } catch (cause) {
    console.warn('[kroma] session store unreadable, starting empty:', cause);
  }
  const store = new DeviceStore(target);
  if (raw !== null) {
    store.load(raw);
  }
  const previous = raw !== null && store.isEmpty() ? await takePreviousAppEntries() : null;
  if (previous) {
    store.startFrom(previous);
  }
  return store;
}
