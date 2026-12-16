const MINUTE_MS = 60_000;

/** What a title carries about its length: its file's, and its provider's in minutes. */
export interface TitleLength {
  durationMs?: number | null;
  metadata?: { runtime?: number | null } | null;
}

/** How long a title runs, in milliseconds: its file's length when the file runs
 *  at least a minute, else the runtime its provider gave, and 0 when neither
 *  knows one. Every screen that states a title's length reads it here. */
export function titleLengthMs(title: TitleLength): number {
  const fileMs = title.durationMs ?? 0;
  if (fileMs >= MINUTE_MS) {
    return fileMs;
  }
  return (title.metadata?.runtime ?? 0) * MINUTE_MS;
}
