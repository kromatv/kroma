import type { Translate } from '@kromatv/i18n';
import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, createElement, type ReactNode, useEffect, useState } from 'react';
import { type CastPlaybackReport, type CastTarget, reportOf, signatureOf } from './cast-report';
import { createPlayheadClock } from './playhead-clock';

function readingOf(target: CastTarget | null) {
  return target
    ? { positionMs: target.controller.cur * 1000, playing: target.controller.playing }
    : null;
}

function changed({ materially, jumped }: { materially: boolean; jumped: boolean }): boolean {
  return materially || jumped;
}

/** Owns the player, deferred seek and notification queue for one television. */
export function createCastBridge() {
  let target: CastTarget | null = null;
  let pendingSeek: { itemId: string; positionMs: number } | null = null;

  const listeners = new Set<() => void>();
  let signature = '';

  /** Fires on a material change (title, transport state, track selection) and
   * when the playhead jumps, which is a seek from any source. It does not fire
   * for the playhead simply advancing, which it does ~4 times a second: senders
   * interpolate that from the clock themselves. */
  function onCastReportChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  const playhead = createPlayheadClock();

  let notifyQueued = false;

  // The player re-registers on every render, and React runs the previous
  // effect's cleanup first, so each tick is `setCastTarget(null)` immediately
  // followed by `setCastTarget(player)`. Notifying on both would flap the
  // reported state several times a second; deferring to a microtask collapses
  // the pair into the one state true at the end of the tick.
  function notifyChange(): void {
    if (notifyQueued) {
      return;
    }
    notifyQueued = true;
    queueMicrotask(() => {
      notifyQueued = false;
      const now = signatureOf(target);
      if (!changed({ materially: now !== signature, jumped: playhead.jumped(readingOf(target)) })) {
        return;
      }
      signature = now;
      for (const listener of listeners) {
        listener();
      }
    });
  }

  /** Register the running player as the cast target (called by the player). */
  function setCastTarget(next: CastTarget | null): void {
    target = next;
    notifyChange();
  }

  /** The running player, or null when the TV is not on the player screen. */
  function castTarget(): CastTarget | null {
    return target;
  }

  /** Remember where a freshly-cast title should start; consumed once its player
   * reports ready. A cast `play` arrives *before* that player exists, so the
   * position cannot simply be seeked at command time. */
  function requestCastSeek(itemId: string, positionMs: number): void {
    pendingSeek = positionMs > 0 ? { itemId, positionMs } : null;
  }

  function takeCastSeek(itemId: string): number | null {
    if (pendingSeek?.itemId !== itemId) {
      return null;
    }
    const { positionMs } = pendingSeek;
    pendingSeek = null;
    return positionMs;
  }

  /** What the receiver reports about the running player, or null when idle. */
  function castReport(t: Translate): CastPlaybackReport | null {
    return target && reportOf(target, t);
  }

  return {
    onCastReportChange,
    setCastTarget,
    castTarget,
    requestCastSeek,
    takeCastSeek,
    castReport,
  };
}
export type CastBridge = ReturnType<typeof createCastBridge>;
const Context = createContext<CastBridge | null>(null);
export const CastBridgeProvider = Context.Provider;
export function CastPlaybackProvider({ children }: { children: ReactNode }) {
  const [bridge] = useState(createCastBridge);
  return createElement(Context.Provider, { value: bridge }, children);
}
export function useCastBridge(): CastBridge {
  return useRequiredContext(Context, 'Cast playback requires CastPlaybackProvider');
}

/** Publish the running player to the cast receiver, with the room it plays in,
 * and apply a position a cast `play` asked for once the engine is ready to
 * honour it. */
export function useCastTarget({ item, controller, room }: CastTarget): void {
  const { setCastTarget, takeCastSeek } = useCastBridge();
  // No dependency array: `controller` is a new object every playback tick, so
  // this re-registers as a plain assignment rather than a diffed effect.
  useEffect(() => {
    setCastTarget({ item, controller, room });
    return () => setCastTarget(null);
  });

  const { ready, seekTo } = controller;
  useEffect(() => {
    if (!ready) {
      return;
    }
    const positionMs = takeCastSeek(item.id);
    if (positionMs != null) {
      seekTo(positionMs / 1000);
    }
  }, [ready, item.id, seekTo, takeCastSeek]);
}
