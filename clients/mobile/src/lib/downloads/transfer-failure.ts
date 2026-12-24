import { TransferInterrupted } from './transfer-hooks';

// iOS NSURLError codes for "the network went away mid-transfer"; background
// sessions absorb most of these on their own, this catches the rest.
const RETRYABLE_IOS = [-1001, -1003, -1004, -1005, -1009, -1020];
// Android DownloadManager codes: unknown, HTTP data error, cannot resume.
const RETRYABLE_ANDROID = [1000, 1004, 1008];
const BUSY = 503;

const RETRYABLE: ReadonlySet<number> = new Set([...RETRYABLE_IOS, ...RETRYABLE_ANDROID, BUSY]);

const RETRYABLE_REASON =
  /\b503\b|service unavailable|network|connection|internet|timed? ?out|unreachable|ECONNRESET|ETIMEDOUT|ENETDOWN|socket/i;

/** What the platform's downloader reported, as {@link TransferInterrupted} when
 * the network or a busy server is at fault, so the title is tried again. */
export function transferFailure(reason: string, code: number): Error {
  const message = `${reason} (code ${code})`;
  return RETRYABLE.has(code) || RETRYABLE_REASON.test(reason)
    ? new TransferInterrupted(message)
    : new Error(message);
}
