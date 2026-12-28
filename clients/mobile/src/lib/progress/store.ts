import type { PendingProgress, PendingProgressStore } from '@kromatv/core';
import { readWhole, writeWhole } from '#mobile/lib/offline/whole-file';
import { onceReadable } from '#mobile/lib/once-readable';
import { privateFolder } from '#mobile/lib/phone-folders';

const DIR = privateFolder('kroma-progress');
const FILE = 'pending.json';

export function pendingProgressStore(): PendingProgressStore {
  return {
    async read(): Promise<unknown> {
      const text = await onceReadable(() => readWhole(DIR, FILE));
      try {
        return JSON.parse(text ?? '[]');
      } catch {
        return [];
      }
    },

    write: (entries: PendingProgress[]) =>
      writeWhole(DIR, FILE, JSON.stringify(entries)).catch(() => undefined),
  };
}
