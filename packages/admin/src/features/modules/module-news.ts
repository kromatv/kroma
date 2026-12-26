import { type ModuleNote, moduleNews } from '@kromatv/core';
import type { KnownModule } from '#admin/features/modules/module-relations';

/** What changed in a module in `locale`, the newest first: by its catalog row,
 *  which is the first to know, else by the manifest the server holds. */
export function newsOf(
  { installed, entry }: Pick<KnownModule, 'installed' | 'entry'>,
  locale: string,
): ModuleNote[] {
  const source = entry?.news ? entry : installed;
  return source ? moduleNews(source, locale) : [];
}

/** The newest change an update brings: one the installed version does not tell
 *  of itself. */
export function updateNote(
  module: Pick<KnownModule, 'installed' | 'entry'>,
  locale: string,
): string | null {
  const held = module.installed?.news ?? {};
  return newsOf(module, locale).find(({ date }) => !(date in held))?.text ?? null;
}
