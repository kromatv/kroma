import type { HlsAudioFilter, HlsMasterDeclaration } from '@kromatv/client/media';

/** What the server is asked for where it plays `mode` itself, for a player with
 * no sound filter of its own. */
export function servedAudioFilter(
  mode: HlsAudioFilter | 'off' | 'boost',
): Pick<HlsMasterDeclaration, 'filter' | 'louder'> {
  if (mode === 'boost') {
    return { louder: true };
  }
  return mode === 'off' ? {} : { filter: mode };
}
