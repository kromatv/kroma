// React Native has no `localStorage`, so without this @kromatv/client keeps no preference of the
// device.

import type { SessionStorage } from '@kromatv/client';
import { Directory, File } from 'expo-file-system';
import { z } from 'zod';
import { privateFolder } from '#mobile/lib/phone-folders';

const FILE_NAME = 'kroma-prefs.json';
const DRAFT_NAME = 'draft.kroma-prefs.json';

const STORED = z.record(z.string(), z.string());

type Preferences = z.infer<typeof STORED>;

function open(): Directory | null {
  try {
    const dir = new Directory(privateFolder('kroma'));
    if (!dir.exists) {
      dir.create({ intermediates: true });
    }
    return dir;
  } catch {
    return null;
  }
}

function parsed(text: string): Preferences {
  try {
    return STORED.catch({}).parse(JSON.parse(text));
  } catch {
    return {};
  }
}

// A move removes the old file first, so a draft alone is the last thing written.
function read(dir: Directory): Preferences | null {
  try {
    const kept = [FILE_NAME, DRAFT_NAME].map((name) => new File(dir, name)).find((f) => f.exists);
    return parsed(kept?.textSync() ?? '{}');
  } catch {
    return null;
  }
}

function write(dir: Directory, data: Preferences): void {
  const draft = new File(dir, DRAFT_NAME);
  draft.writeSync(JSON.stringify(data));
  draft.moveSync(new File(dir, FILE_NAME), { overwrite: true });
}

class DeviceStore implements SessionStorage {
  private readonly dir = open();
  private data: Preferences = {};
  private known = false;

  getItem(key: string): string | null {
    this.catchUp();
    return this.data[key] ?? null;
  }

  setItem(key: string, value: string): void {
    this.catchUp();
    this.data[key] = value;
    this.flush();
  }

  removeItem(key: string): void {
    this.catchUp();
    delete this.data[key];
    this.flush();
  }

  private catchUp(): void {
    if (this.known || !this.dir) {
      return;
    }
    const kept = read(this.dir);
    if (kept) {
      this.data = { ...kept, ...this.data };
      this.known = true;
    }
  }

  private flush(): void {
    if (!this.dir || !this.known) {
      return;
    }
    try {
      write(this.dir, this.data);
    } catch (cause) {
      console.warn('[kroma] preference store write failed:', cause);
    }
  }
}

/** Create the root-owned backend before rendering session and preference consumers. */
export function createDeviceStore(): DeviceStore {
  const store = new DeviceStore();
  return store;
}
