import { z } from 'zod';
import type { RequestContext } from '../../core/http';

/** What a restore wrote, in rows per table, and the ids of the modules whose
 * data did not come over: the backup did not hold it, the module is not
 * installed here, or its database refused it. */
export const BackupImportResult = z.object({
  imported: z.record(z.string(), z.number()),
  leftOut: z.array(z.string()).default([]),
  rescanStarted: z.boolean(),
});
export type BackupImportResult = z.infer<typeof BackupImportResult>;

/** The libraries of this server a restore would remove, each by id and name. */
export const BackupPreview = z.object({
  removedLibraries: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type BackupPreview = z.infer<typeof BackupPreview>;

/** The backups the server saves by itself, each night by default. `folder` is
 * where they go: the one the owner chose (`chosen`), else the data folder's
 * own. `keep` is how many the folder keeps. */
export const BackupSchedule = z.object({
  enabled: z.boolean(),
  folder: z.string(),
  chosen: z.boolean(),
  keep: z.number(),
});
export type BackupSchedule = z.infer<typeof BackupSchedule>;

/** A change to the scheduled backups. An empty `folder` goes back to the data
 * folder's own. */
export interface BackupScheduleChange {
  enabled?: boolean;
  folder?: string;
  keep?: number;
}

export interface BackupImportOptions {
  password?: string;
  reset?: boolean;
}

const flag = (on?: boolean) => (on ? '1' : undefined);

function hexUtf8(s?: string): string | undefined {
  if (!s) {
    return undefined;
  }
  return Array.from(new TextEncoder().encode(s))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function headers(opts?: BackupImportOptions) {
  return {
    'x-backup-password': hexUtf8(opts?.password),
    'x-backup-reset': flag(opts?.reset),
  };
}

/** Portable backup: take one out, put one back. Requires `settings.manage`. */
export function backupApi(ctx: RequestContext) {
  return {
    schedule: () => ctx.get('/admin/backup/schedule', BackupSchedule),

    /** The server refuses a folder its picker would not offer. */
    changeSchedule: (change: BackupScheduleChange) =>
      ctx.put('/admin/backup/schedule', BackupSchedule, { body: change }),

    /** A `password` encrypts the archive (`.kroma`), else it is a plain `.zip`. */
    export: (password?: string) =>
      ctx.blob('/admin/backup/export', { headers: { 'x-backup-password': hexUtf8(password) } }),

    /** Restores a `.zip`, a `.kroma` or an old `.json`, then scans again so the ids match. */
    import: (file: Blob, opts?: BackupImportOptions) =>
      ctx.upload('/admin/backup/import', file, BackupImportResult, { headers: headers(opts) }),

    /** What `import` would remove, restoring nothing. */
    preview: (file: Blob, opts?: BackupImportOptions) =>
      ctx.upload('/admin/backup/import/preview', file, BackupPreview, { headers: headers(opts) }),
  };
}
