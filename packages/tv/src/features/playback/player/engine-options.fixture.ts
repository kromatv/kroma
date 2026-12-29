import type { HlsMasterDeclaration, MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { fakeListeners } from '#tv/shared/playback/engine.fixture';
import type { EngineOptions } from './base-engine';

/** A client whose addresses echo what the engine asked for, so a test reads the
 * exact file or master it composed; `declared` collects what each master said of
 * the set. */
export function echoClient(declared: HlsMasterDeclaration[] = []) {
  return fakeClient({
    media: {
      streamUrl: (id: string) => `stream:${id}`,
      hlsMasterUrl: (...[id, aac = false, startSec = 0, audio = 0, declaration = {}]) => {
        declared.push(declaration);
        const filter = declaration.filter ? `:${declaration.filter}` : '';
        const louder = declaration.louder ? ':louder' : '';
        return `master:${id}:${aac}:${startSec}:${audio}${filter}${louder}`;
      },
    },
  });
}

/** Opens `item` in its own file, from the start. */
export const optionsFor =
  (client: EngineOptions['client'], item: MediaItem) =>
  (over: Partial<EngineOptions> = {}): EngineOptions => ({
    client,
    item,
    durationSec: 100,
    initialRendition: 0,
    startSec: 0,
    direct: true,
    listeners: fakeListeners(),
    ...over,
  });
