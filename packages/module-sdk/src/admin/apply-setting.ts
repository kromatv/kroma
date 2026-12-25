import type { SettingGroup, SettingRow } from '@kromatv/client/admin';

// A secret's row keeps only whether it has a value, so a key never stays in the page's memory.
export function applySetting(groups: SettingGroup[], key: string, value: unknown): SettingGroup[] {
  const applied = (r: SettingRow): SettingRow =>
    r.kind === 'secret' || r.kind === 'password'
      ? { ...r, value: '', configured: Boolean(value) }
      : { ...r, value };
  return groups.map((g) => ({
    ...g,
    rows: g.rows.map((r) => (r.key === key ? applied(r) : r)),
  }));
}
