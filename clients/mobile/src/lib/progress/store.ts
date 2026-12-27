import type { PendingProgress, PendingProgressStore } from '@kromatv/core';
import * as FileSystem from 'expo-file-system/legacy';
import { readWhole, writeWhole } from '#mobile/lib/offline/whole-file';
import { onceReadable } from '#mobile/lib/once-readable';

const DIR = `${FileSystem.documentDirectory}kroma-progress/`;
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
