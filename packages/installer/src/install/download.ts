import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import type { LogLine } from '../shared/run';

export interface Pinned {
  sha256: string;
  size: number;
}

/**
 * Writes what `url` serves to `dest`, and leaves nothing there when it fails.
 * Unpinned, a redirect is refused: these URLs serve the file directly, and
 * refusing a hop is what stops the download being pointed somewhere else.
 * Pinned, a redirect is followed, because bytes of another size or another
 * digest are refused wherever they came from.
 */
export async function download(
  url: string,
  dest: string,
  log: LogLine,
  pinned?: Pinned,
): Promise<void> {
  const response = await fetch(url, { redirect: pinned ? 'follow' : 'error' });
  if (!response.ok || !response.body) {
    throw new Error(`GET ${url} answered ${response.status}`);
  }

  const arrived = new Arrived(url, pinned);
  const report = tenths(pinned?.size ?? lengthOf(response), log);
  const metered = async function* (source: AsyncIterable<Uint8Array>) {
    for await (const chunk of source) {
      arrived.take(chunk);
      report(arrived.bytes);
      yield chunk;
    }
  };

  const sink = createWriteStream(dest);
  try {
    await pipeline(response.body, metered, sink);
    arrived.verify();
  } catch (error) {
    if (!sink.closed) {
      await new Promise<void>((resolve) => sink.once('close', resolve));
    }
    await rm(dest, { force: true });
    throw error;
  }
}

class Arrived {
  bytes = 0;
  private readonly hash = createHash('sha256');

  constructor(
    private readonly url: string,
    private readonly pinned?: Pinned,
  ) {}

  take(chunk: Uint8Array): void {
    this.bytes += chunk.byteLength;
    if (this.pinned && this.bytes > this.pinned.size) {
      throw new Error(`${this.url} serves more than it lists`);
    }
    this.hash.update(chunk);
  }

  verify(): void {
    if (!this.pinned) {
      return;
    }
    const { size, sha256 } = this.pinned;
    if (this.bytes !== size || this.hash.digest('hex') !== sha256) {
      throw new Error(`${this.url} did not serve the file its release lists`);
    }
  }
}

function lengthOf(response: Response): number {
  return Number(response.headers.get('content-length') ?? '0');
}

function tenths(total: number, log: LogLine): (written: number) => void {
  let reported = 0;
  return (written) => {
    const percent = total ? Math.floor((written / total) * 100) : 0;
    if (percent >= reported + 10) {
      reported = percent;
      log(`  ${percent}% of ${(total / 1e6).toFixed(0)} MB`);
    }
  };
}
