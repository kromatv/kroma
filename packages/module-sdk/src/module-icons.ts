import { hasGlyph, type IconName } from '@kromatv/ui/kit';

const SHORT_NAMES: ReadonlyMap<string, IconName> = new Map([
  ['tv', 'device-tv'],
  ['chart', 'chart-bar'],
  ['stats', 'chart-bar'],
  ['ai', 'sparkles'],
  ['vpn', 'shield-lock'],
  ['subtitles', 'language'],
  ['task', 'subtask'],
  ['lights', 'bulb'],
]);

/** The glyph a module's `icon` names: any the kit draws, or one of the short
 *  names above, and `apps` for anything else. `drawn` says which names this
 *  client draws; the kit's `useHasGlyph()` adds the ones it can still fetch. */
export function resolveModuleIcon(
  name?: string,
  drawn: (name: string) => name is IconName = hasGlyph,
): IconName {
  if (!name) {
    return 'apps';
  }
  return SHORT_NAMES.get(name) ?? (drawn(name) ? name : 'apps');
}
