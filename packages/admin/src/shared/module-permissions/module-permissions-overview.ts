import type { MessageKey, Translate } from '@kromatv/i18n';
import {
  type ModuleAccess,
  type PermissionAccess,
  type PermissionCategory,
  permissionGroups,
  type PermissionSource,
  tileGroups,
} from '#admin/shared/module-permissions/module-permissions';
import { mergeSources } from '#admin/shared/module-permissions/module-permissions-sources';
import { listOf, opening } from '#admin/shared/module-permissions/module-permissions-words';

const LINES_SHOWN = 3;

const HOST: readonly [first: MessageKey, then: MessageKey] = [
  'modulePermissions.verdictHostFirst',
  'modulePermissions.verdictHost',
];

/** What reaches past a module's isolation, as the clauses of one sentence:
 *  the programs it starts, the server's own connection, the devices in a
 *  television's home and a change to the accounts. Empty for a module that
 *  stays inside it. */
export function extendedReasons(source: PermissionSource, t: Translate): string[] {
  const said: Partial<Record<PermissionCategory, string>> = {
    run: t('modulePermissions.verdictRun', { programs: listOf(source.permissions.run ?? [], t) }),
    accounts: t('modulePermissions.verdictAccounts'),
    television: t('modulePermissions.verdictTelevision'),
  };
  const [first, then] = HOST;
  return permissionGroups(source, t)
    .filter((group) => group.extended)
    .map((group, at) => said[group.category] ?? t(at === 0 ? first : then));
}

/** The one sentence a module's security card opens with when it reaches past
 *  its isolation, or null when it does not. */
export function extendedSentence(source: PermissionSource, t: Translate): string | null {
  const reasons = extendedReasons(source, t);
  if (reasons.length === 0) {
    return null;
  }
  return t('modulePermissions.verdictExtended', { reasons: opening(listOf(reasons, t)) });
}

/** A kind of access several modules of an install may share, said once. */
export interface SharedAccess {
  category: PermissionCategory;
  access: PermissionAccess | null;
  brief: string;
  modules: readonly string[];
}

/** What an install lets its modules do, said once for all of them: one line
 *  per module that reaches past its isolation, then the few kinds of access
 *  that weigh most, each with the modules that have it. */
export function consentOverview(
  entries: readonly ModuleAccess[],
  t: Translate,
): { extended: { id: string; line: string }[]; shared: SharedAccess[] } {
  const declared = entries.flatMap((entry) =>
    entry.source ? [{ ...entry, source: entry.source }] : [],
  );
  const extended = declared.flatMap(({ id, name, source }) => {
    const reasons = extendedReasons(source, t);
    if (reasons.length === 0) {
      return [];
    }
    return [{ id, line: t('modulePermissions.extendedBy', { name, reasons: listOf(reasons, t) }) }];
  });
  const reached = declared.map(({ name, source }) => ({
    name,
    categories: new Set(permissionGroups(source, t).map((group) => group.category)),
  }));
  const merged = permissionGroups(mergeSources(declared.map(({ source }) => source)), t);
  const shared = tileGroups(merged)
    .slice(0, LINES_SHOWN)
    .map(({ category, access, brief }) => ({
      category,
      access,
      brief,
      modules: reached.filter((one) => one.categories.has(category)).map((one) => one.name),
    }));
  return { extended, shared };
}
