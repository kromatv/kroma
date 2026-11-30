import { HOT_EVENT, type KromaModule, type ModuleRegistry } from '@kromatv/module-sdk';
import { z } from 'zod';

const Announced = z.looseObject({ id: z.string(), version: z.string() });

function announced(event: Event): KromaModule | null {
  if (!(event instanceof CustomEvent)) {
    return null;
  }
  const detail: unknown = event.detail;
  return isModule(detail) ? detail : null;
}

function isModule(value: unknown): value is KromaModule {
  return Announced.safeParse(value).success;
}

/** Swaps a module whose frontend `kroma dev` serves for the newer copy its
 *  entry announces on save, then calls `onSwap` so the host re-reads its
 *  pages. Announcements for any other module are ignored. Returns the
 *  unsubscribe. */
export function watchHotModules(
  registry: ModuleRegistry,
  isDev: (id: string) => boolean,
  onSwap: () => void,
): () => void {
  const listener = (event: Event) => {
    const next = announced(event);
    if (!next || !isDev(next.id)) {
      return;
    }
    registry.unregister(next.id);
    registry.register(next);
    onSwap();
  };
  globalThis.addEventListener(HOT_EVENT, listener);
  return () => globalThis.removeEventListener(HOT_EVENT, listener);
}
