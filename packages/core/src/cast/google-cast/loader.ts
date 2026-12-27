import type { MediaItem } from '@kromatv/client/media';
import type { GoogleCastBridge } from './bridge';
import type { Casting } from './casting';
import { noteOf } from './note';
import { type GoogleCastLoadDeps, type PlannedLoad, planLoad } from './load';
import type { GoogleCastChoice } from './plan';
import { GOOGLE_CAST_RUNGS, rungBelow } from './rungs';

/** What loading needs: the bridge, what a LOAD is built from, and whether the
 *  load under way is still the one wanted. */
export interface GoogleCastLoader {
  bridge: GoogleCastBridge;
  deps: GoogleCastLoadDeps;
  current: () => boolean;
}

/** A title to put on the TV: where in it, from which rung down, and whether it
 *  waits there. */
export interface LoadIntent {
  item: MediaItem;
  choice: GoogleCastChoice;
  atSec: number;
  rung: number;
  paused: boolean;
}

const LOAD_MS = 30_000;

async function answered(load: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silence = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('the TV never answered the load')), LOAD_MS);
  });
  try {
    await Promise.race([load, silence]);
  } finally {
    clearTimeout(timer);
  }
}

function castingOf(intent: LoadIntent, planned: PlannedLoad): Casting {
  const rendition = intent.choice.subtitleIndex;
  return {
    item: intent.item,
    choice: intent.choice,
    rendition,
    textPending: rendition !== null,
    rung: intent.rung,
    originSec: planned.originSec,
    playedAt: null,
    pausedAt: null,
  };
}

/** Loads `intent` on its rung and, while the TV refuses or never answers, on
 *  each rung below. Resolves what the TV took, or null once every rung was
 *  refused or a newer load took over. */
export async function loadDown(
  loader: GoogleCastLoader,
  intent: LoadIntent,
): Promise<Casting | null> {
  const rung = GOOGLE_CAST_RUNGS[intent.rung];
  if (!rung || !loader.current()) {
    return null;
  }
  const { item, choice, atSec } = intent;
  const planned = await planLoad(loader.deps, { item, choice, atSec, rung });
  if (!loader.current()) {
    return null;
  }
  const casting = castingOf(intent, planned);
  try {
    await answered(loader.bridge.load({ ...planned.load, note: noteOf(casting) }));
  } catch {
    return loadDown(loader, { ...intent, rung: rungBelow(item, intent.rung) });
  }
  return casting;
}
