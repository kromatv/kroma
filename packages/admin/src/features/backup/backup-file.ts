const ENCRYPTED_HEAD = [0x4b, 0x52, 0x4f, 0x4d, 0x41, 0x42, 0x4b, 0x31, 0x0a];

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

function head(data: Blob, length: number): Promise<Uint8Array> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.addEventListener('loadend', () => {
      const { result } = reader;
      resolve(
        result === null || typeof result === 'string' ? new Uint8Array() : new Uint8Array(result),
      );
    });
    reader.readAsArrayBuffer(data.slice(0, length));
  });
}

/** Whether `data` is an encrypted backup, read from its first bytes, so a
 *  restore asks for a password only when one is needed. */
export async function isEncryptedBackup(data: Blob): Promise<boolean> {
  const bytes = await head(data, ENCRYPTED_HEAD.length);
  return ENCRYPTED_HEAD.every((byte, i) => bytes[i] === byte);
}
