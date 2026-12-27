const ENCRYPTED_HEAD = { bytes: 9, base64: 'S1JPTUFCSzEK' };

/** What a backup is picked from, as a file input's `accept`. A `.kroma` file
 *  has no type of its own, so a phone offers it as any binary file. */
export const BACKUP_KINDS = [
  '.zip',
  '.kroma',
  '.json',
  'application/zip',
  'application/json',
  'application/octet-stream',
] as const;

/** The name an export made on `day` is saved under. */
export function backupFileName(day: Date): string {
  return `kroma-backup-${day.toISOString().slice(0, 10)}.kroma`;
}

/** Whether `data` is an encrypted backup, read from its first bytes, so a
 *  restore asks for a password only when one is needed. */
export function isEncryptedBackup(data: Blob): Promise<boolean> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.addEventListener('loadend', () => {
      const { result } = reader;
      resolve(typeof result === 'string' && result.endsWith(`,${ENCRYPTED_HEAD.base64}`));
    });
    reader.readAsDataURL(data.slice(0, ENCRYPTED_HEAD.bytes));
  });
}
