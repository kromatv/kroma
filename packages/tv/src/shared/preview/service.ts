// Samsung's background service publishes the carousel and cannot reach KROMA, so the tiles are
// written where it can read them.

import type { KromaClient } from '@kromatv/client';
import type { ContinueItem, MediaCard } from '@kromatv/client/media';
import { buildPreviewData } from '#tv/shared/preview/cards';
import { type Tizen, type TizenFile, tizen } from '#tv/shared/preview/tizen';

// Must match the <tizen:service id> in clients/tizen/public/config.xml.
const SERVICE_ID = 'KromaTV001.PreviewSvc';
const PRIVATE_DIR = 'wgt-private';
const PREVIEW_FILE = 'preview.json';
// Samsung asks for at most one refresh every 10 minutes.
const REPUBLISH_MS = 10 * 60 * 1000;

function writePrivateFile(t: Tizen, name: string, data: string): Promise<void> {
  return new Promise((resolve, reject) => {
    t.filesystem.resolve(
      PRIVATE_DIR,
      // Thrown inside the platform's callback, an error escapes the promise, which then never
      // settles.
      (dir) => {
        try {
          let file: TizenFile | null;
          try {
            file = dir.resolve(name);
          } catch {
            file = dir.createFile(name);
          }
          if (!file) {
            throw new Error(`tizen filesystem gave no file for ${name}`);
          }
          file.openStream(
            'w',
            // Its own callback, so it needs its own guard.
            (stream) => {
              try {
                try {
                  stream.write(data);
                } finally {
                  stream.close();
                }
                resolve();
              } catch (error) {
                reject(error);
              }
            },
            reject,
            'UTF-8',
          );
        } catch (error) {
          reject(error);
        }
      },
      reject,
      'rw',
    );
  });
}

// The television also polls the service, so a failure only delays the refresh.
function nudgeService(t: Tizen): void {
  try {
    const ctl = new t.ApplicationControl('http://tizen.org/appcontrol/operation/pick');
    t.application.launchAppControl(ctl, SERVICE_ID, undefined, () => undefined);
  } catch {
    /* ignore */
  }
}

/** The mounted catalogue owns the refresh budget, including server switches. */
export function createPreviewPublisher() {
  let lastNudge = 0;

  return async function publishPreview(client: KromaClient, movies: MediaCard[]): Promise<void> {
    const t = tizen();
    if (!t) {
      return;
    }
    let continueItems: ContinueItem[] = [];
    try {
      continueItems = await client.playback.continueWatching();
    } catch {
      /* not logged in / no progress yet */
    }
    const data = buildPreviewData(client, movies, continueItems);
    if (!data) {
      return;
    }
    try {
      await writePrivateFile(t, PREVIEW_FILE, data);
      const now = Date.now();
      if (now - lastNudge >= REPUBLISH_MS) {
        lastNudge = now;
        nudgeService(t);
      }
    } catch {
      /* best-effort: the carousel keeps its previous contents */
    }
  };
}
