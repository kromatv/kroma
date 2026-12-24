import { buildOf, type Ping, size } from './schemas';
import type { InstanceRow } from './store';

/** One line of the `instances` table, where a detail nobody reported is null. */
export interface StoredRow {
  id: string;
  first_seen: number;
  last_seen: number;
  version: string;
  target: string;
  install: string;
  country: string | null;
  clients_tv: number | null;
  clients_mobile: number | null;
  clients_desktop: number | null;
  locales: string | null;
  modules: string | null;
  users: number | null;
  titles: number | null;
  build: number | null;
  flagged: number;
}

function parseList(raw: string | null): string[] | undefined {
  if (raw === null) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return undefined;
  }
}

function devicesOf(row: StoredRow): InstanceRow['clients'] {
  const { clients_tv: tv, clients_mobile: mobile, clients_desktop: desktop } = row;
  return tv === null || mobile === null || desktop === null ? undefined : { tv, mobile, desktop };
}

export function toRow(row: StoredRow): InstanceRow {
  return {
    id: row.id,
    firstSeen: row.first_seen,
    lastSeen: row.last_seen,
    version: row.version,
    target: row.target,
    install: row.install,
    country: row.country,
    clients: devicesOf(row),
    locales: parseList(row.locales),
    modules: parseList(row.modules),
    users: row.users ?? undefined,
    titles: row.titles ?? undefined,
    build: row.build ?? undefined,
    flagged: row.flagged !== 0,
  };
}

const listed = (values: string[] | undefined) =>
  values === undefined ? null : JSON.stringify(values);

const deviceColumns = (clients: Ping['clients']) =>
  clients ? [clients.tv, clients.mobile, clients.desktop] : [null, null, null];

/** What a heartbeat writes, in the order `UPSERT` binds it. */
export function boundValues(ping: Ping, country: string | null, now: number): unknown[] {
  const { users = null, titles = null } = size(ping);
  return [
    ping.id,
    now,
    ping.version,
    ping.commit,
    ping.target,
    ping.install,
    country,
    ...deviceColumns(ping.clients),
    listed(ping.locales),
    listed(ping.modules),
    users,
    titles,
    buildOf(ping) ?? null,
  ];
}
