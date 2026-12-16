import type { StorePlanModule } from '@kromatv/client/modules';
import type { Translate } from '@kromatv/i18n';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { listOf, tableWord } from '#admin/shared/module-permissions/module-permissions-words';

type Answered = Readonly<{ point: string; id?: string | null }>;

type Declares = Readonly<{
  contributes?: readonly Answered[] | null;
  storage?: Readonly<{ adopt?: readonly string[] | null }> | null;
}>;

/** A module an install replaces or brings, as far as an update's other
 *  changes go. */
export interface ChangeRow extends Partial<
  Pick<StorePlanModule, 'storage' | 'contributes' | 'installedVersion'>
> {
  id: string;
  name: string;
  installedElsewhere?: boolean;
}

/** Something an update changes besides the access it asks for: points the
 *  module now answers, core tables it takes into its own database, or a catalog
 *  other than the one its installed copy came from. */
export type UpdateChange =
  | { kind: 'answers'; id: string; name: string; points: string[] }
  | { kind: 'adopts'; id: string; name: string; tables: string[] }
  | { kind: 'elsewhere'; id: string; name: string };

const pointName = ({ point, id }: Answered): string => (id ? `${point}:${id}` : point);

const answered = (module: Declares): string[] => (module.contributes ?? []).map(pointName);

const adopted = (module: Declares): readonly string[] => module.storage?.adopt ?? [];

const addedTo = (next: readonly string[], before: readonly string[]): string[] =>
  next.filter((item) => !before.includes(item));

function changesOf(row: ChangeRow, before: AdminModule): UpdateChange[] {
  const { id, name } = row;
  const points = addedTo(answered(row), answered(before));
  const tables = addedTo(adopted(row), adopted(before));
  const changes: UpdateChange[] = [];
  if (points.length > 0) {
    changes.push({ kind: 'answers', id, name, points });
  }
  if (tables.length > 0) {
    changes.push({ kind: 'adopts', id, name, tables });
  }
  if (row.installedElsewhere) {
    changes.push({ kind: 'elsewhere', id, name });
  }
  return changes;
}

/** What each module an install updates changes besides the access it asks
 *  for. Empty for a module that is not installed yet. */
export function updateChanges(
  rows: readonly ChangeRow[],
  installed: readonly AdminModule[],
): UpdateChange[] {
  return rows.flatMap((row) => {
    const before = row.installedVersion ? installed.find((one) => one.id === row.id) : undefined;
    return before ? changesOf(row, before) : [];
  });
}

/** The sentence an install plan says a change with. */
export function changeText(change: UpdateChange, t: Translate): string {
  if (change.kind === 'answers') {
    return t('modulePermissions.updateAnswers', {
      name: change.name,
      points: listOf(change.points, t),
    });
  }
  if (change.kind === 'adopts') {
    const tables = change.tables.map((table) => tableWord(table, t).text);
    return t('modulePermissions.updateAdopts', { name: change.name, tables: listOf(tables, t) });
  }
  return t('modulePermissions.updateElsewhere', { name: change.name });
}
