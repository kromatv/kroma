/** Seconds: a position at or under this is the top of the film, where an anchored
 * master starts by itself and no seek is owed. */
export const AT_FILM_START_SEC = 0.5;

const PLAYLIST_NOT_WRITTEN_YET = 503;
const ATTEMPTS = 4;
const FIRST_WAIT_MS = 500;

const sleep = (ms: number) => new Promise((wake) => setTimeout(wake, ms));

/**
 * Asks for an anchored master, again while the server answers 503: a playlist
 * ffmpeg has not written yet while its session keeps running. The last answer is
 * handed back whatever it is. Abort `signal` once the anchor this was asked for
 * is abandoned, so a master nobody is waiting for cannot retire the session of
 * the anchor that replaced it.
 */
export function fetchMaster(url: string, signal?: AbortSignal): Promise<Response> {
  const init = signal ? { signal } : undefined;
  const ask = async (asked: number, wait: number): Promise<Response> => {
    const answer = await fetch(url, init);
    if (answer.status !== PLAYLIST_NOT_WRITTEN_YET || asked >= ATTEMPTS) {
      return answer;
    }
    await sleep(wait);
    if (signal?.aborted) {
      return answer;
    }
    return ask(asked + 1, wait * 2);
  };
  return ask(1, FIRST_WAIT_MS);
}

/** What a server says of a master before any of it is played. */
export interface MasterReach {
  /** The second of the film its clock starts at. */
  startSec: number;
  /** Whether every second after that can be sought to, none being left to write. */
  isWhole: boolean;
}

/** Whether a master answered with `headers` has the whole film from its start on. */
export function isWholeMaster(headers: Pick<Headers, 'get'>): boolean {
  return headers.get('X-Hls-Whole') === '1';
}

/** The reach of a master: the server seeks to the keyframe at-or-before the
 * requested anchor (`-noaccurate_seek`) and reports it via the `X-Hls-Start`
 * header. Using the requested anchor as `baseSec` would drift the absolute clock
 * by up to one GOP, desyncing the progress bar and every subtitle cue after a
 * resume/seek/audio switch. A master that never answers, or answers without
 * naming its start, keeps the requested anchor. */
export async function resolveMaster(url: string, requested: number): Promise<MasterReach> {
  try {
    const answer = await fetchMaster(url);
    const real = namedStart(answer);
    const startSec = Number.isFinite(real) ? real : requested;
    return { startSec, isWhole: isWholeMaster(answer.headers) };
  } catch {
    return { startSec: requested, isWhole: false };
  }
}

/** The start {@link resolveMaster} finds, known at once at the top of the film. */
export async function resolveMasterStart(url: string, requested: number): Promise<number> {
  if (requested <= AT_FILM_START_SEC) {
    return 0;
  }
  const { startSec } = await resolveMaster(url, requested);
  return startSec;
}

// `Number(null)` is 0, and would start the film from the top.
function namedStart(answer: Response): number {
  const named = answer.headers.get('X-Hls-Start');
  return named === null ? Number.NaN : Number(named);
}
