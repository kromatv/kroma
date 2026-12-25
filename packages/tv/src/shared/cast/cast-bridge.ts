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

  /** On a change, and when the playhead jumps. Not for its advance, about four times a second,
   * which the senders work out themselves. */
  function onCastReportChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  const playhead = createPlayheadClock();

  let notifyQueued = false;

  // The player registers again on every render, null first: a microtask joins the pair, or the
  // state would flap.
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

  function setCastTarget(next: CastTarget | null): void {
    target = next;
    notifyChange();
  }

  function castTarget(): CastTarget | null {
    return target;
  }

  /** A cast `play` arrives before the player exists, so its position waits here. */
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
  // No dependency array: `controller` is new on every tick, so this is a plain assignment.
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
