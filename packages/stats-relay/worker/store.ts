// Everything the collector keeps, behind one narrow interface so the routes and
// the rules can be tested against an in-memory stand-in.

import type { Ping } from './schemas';

export interface InstanceRow {
  id: string;
  firstSeen: number;
  lastSeen: number;
  version: string;
  target: string;
  install: string;
  country: string | null;
  /** Absent when the operator dropped that block, never an empty stand-in. */
  clients?: { tv: number; mobile: number; desktop: number };
  locales?: string[];
  modules?: string[];
  users?: number;
  titles?: number;
  /** The CI build number, 0 for a server built from source, absent on an older shape. */
  build?: number;
  flagged: boolean;
}

export interface DailyRow {
  day: string;
  instances: number;
  clients: number;
  /** Null on a day fewer than `SIZE_REPORTERS` counted installs reported a size. */
  users: number | null;
  titles: number | null;
}

export interface Store {
  /** Write one heartbeat. `first_seen` is never moved by a later ping. */
  upsert(ping: Ping, country: string | null, now: number): Promise<void>;
  /** Whether this install already has a row. */
  has(id: string): Promise<boolean>;
  /** Every stored row. The published rules are applied in `aggregate`, not here. */
  all(): Promise<InstanceRow[]>;
  daily(): Promise<DailyRow[]>;
  flag(ids: string[]): Promise<void>;
  record(row: DailyRow): Promise<void>;
  /** Forget rows nobody has heard from since `before`. */
  prune(before: number): Promise<void>;
  /** Forget one install on its own request. */
  forget(id: string): Promise<void>;
}
