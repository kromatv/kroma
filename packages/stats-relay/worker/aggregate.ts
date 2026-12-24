// What the public page is allowed to see, and the rules that decide it.
//
// Nothing here reads a row out to a caller: every number below is a count over
// installs, never an install.

import { buildAges } from './build-age';
import type { DailyRow, InstanceRow } from './store';

const DAY = 86_400;

/** An install counts as running if it was heard from inside this window. */
export const ACTIVE_DAYS = 30;

/**
 * And only once its first and latest reports are this far apart. A fake fleet
 * has to keep reporting for a week before it moves the number, which is the
 * difference between minting ids and maintaining them, and an install that
 * reports once and is never heard from again never counts at all.
 */
export const SETTLE_DAYS = 7;

/**
 * A total of accounts and titles is published once this many installs report a
 * size, so the sum is never one install's own library.
 */
export const SIZE_REPORTERS = 2;

/** One bar: what it names, and how many installs have it. */
export interface Counted {
  key: string;
  n: number;
}

/**
 * How many of the counted installs supplied each optional block. A breakdown is
 * over the servers that reported it, not over every server, and publishing the
 * denominator is what keeps that readable rather than misleading. `sizes` is
 * narrower than `statistics`: a server still on the banded shape reports its
 * devices and has no size.
 */
export interface Reports {
  usage: number;
  statistics: number;
  sizes: number;
  builds: number;
}

/** Accounts and titles summed over the installs that report a size, or null
 * until `SIZE_REPORTERS` of them do. */
export interface Sizes {
  users: number;
  titles: number;
}

/** How many counted installs the edge could place in a country, and how many
 * countries that is. */
export interface Located {
  servers: number;
  countries: number;
}

interface Aggregate {
  instances: number;
  settling: number;
  reports: Reports;
  clients: { tv: number; mobile: number; desktop: number; total: number };
  sizes: Sizes | null;
  located: Located;
  versions: Counted[];
  platforms: Counted[];
  installs: Counted[];
  builds: Counted[];
  countries: Counted[];
  locales: Counted[];
  modules: Counted[];
  history: DailyRow[];
  updatedAt: number;
}

/** Heard from inside the active window. */
export function active(row: InstanceRow, now: number): boolean {
  return row.lastSeen >= now - ACTIVE_DAYS * DAY;
}

/** A daily heartbeat is never further apart than this, so a row heard from inside it
 * is still reporting. */
export const REPORTING_DAYS = 2;

/** First seen inside the settling window and still reporting: a server that will
 * count if it keeps going. A trial run that reported once and went quiet is
 * neither counted nor settling. */
export function settling(row: InstanceRow, now: number): boolean {
  return (
    !row.flagged &&
    row.firstSeen > now - SETTLE_DAYS * DAY &&
    row.lastSeen >= now - REPORTING_DAYS * DAY
  );
}

/** Reported across the whole settling window, from its first report to its latest. */
export function settled(row: InstanceRow): boolean {
  return row.lastSeen - row.firstSeen >= SETTLE_DAYS * DAY;
}

/** The rows that count: heard from recently, reporting for long enough to be
 * real, and not flagged by the nightly sweep. */
export function counted(rows: InstanceRow[], now: number): InstanceRow[] {
  return rows.filter((row) => !row.flagged && active(row, now) && settled(row));
}

// One install counts once for a language or a module, however many of its
// devices ask for it: the number means "installs that have this", not "devices".
function unique(values: string[]): string[] {
  return [...new Set(values)];
}

// A Map, not an object: the keys are language tags and version strings off the
// wire, and `constructor` or `toString` read back as an inherited value that a
// `?? 0` never sees. `Accept-Language: constructor` is a one-line page-breaker.
function tally(values: Iterable<string>): Map<string, number> {
  const out = new Map<string, number>();
  for (const value of values) {
    if (!value) {
      continue;
    }
    out.set(value, (out.get(value) ?? 0) + 1);
  }
  return out;
}

/**
 * Every entry, heaviest first, then by name. An array of pairs rather than an
 * object, because an object reorders keys that look like array indices: a fork
 * reporting `version: "2"` would jump to the head of the chart whatever its
 * count.
 */
export function ranked(counts: Map<string, number>): Counted[] {
  return [...counts]
    .sort(([a, na], [b, nb]) => nb - na || a.localeCompare(b))
    .map(([key, n]) => ({ key, n }));
}

// `x86_64-unknown-linux-musl` -> `linux-musl`, `aarch64-apple-darwin` ->
// `darwin`: the architecture narrows an install further than an aggregate needs
// to, and the vendor word of a Rust triple says nothing at all.
const VENDORS = new Set(['unknown', 'pc', 'apple', 'none']);

function platform(target: string): string {
  const [, second, ...rest] = target.split('-');
  if (second === undefined) {
    return target;
  }
  const os = VENDORS.has(second) ? rest : [second, ...rest];
  return os.join('-') || target;
}

function sum(rows: InstanceRow[], of: (row: InstanceRow) => number | undefined): number {
  return rows.reduce((total, row) => total + (of(row) ?? 0), 0);
}

const isSized = (row: InstanceRow) => row.users !== undefined && row.titles !== undefined;

function sizes(rows: InstanceRow[]): Sizes | null {
  const sized = rows.filter(isSized);
  if (sized.length < SIZE_REPORTERS) {
    return null;
  }
  return { users: sum(sized, (row) => row.users), titles: sum(sized, (row) => row.titles) };
}

function devices(rows: InstanceRow[]): Aggregate['clients'] {
  const tv = sum(rows, (row) => row.clients?.tv);
  const mobile = sum(rows, (row) => row.clients?.mobile);
  const desktop = sum(rows, (row) => row.clients?.desktop);
  return { tv, mobile, desktop, total: tv + mobile + desktop };
}

function reports(rows: InstanceRow[]): Reports {
  return {
    usage: rows.filter((row) => row.modules !== undefined || row.locales !== undefined).length,
    statistics: rows.filter((row) => row.clients !== undefined).length,
    sizes: rows.filter(isSized).length,
    builds: rows.filter((row) => row.build !== undefined).length,
  };
}

const rankedBy = (rows: InstanceRow[], of: (row: InstanceRow) => string[]) =>
  ranked(tally(rows.flatMap(of)));

export function aggregate(rows: InstanceRow[], history: DailyRow[], now: number): Aggregate {
  const live = counted(rows, now);
  const placed = live.flatMap((row) => (row.country ? [row.country] : []));
  const builds = live.flatMap((row) => (row.build === undefined ? [] : [row.build]));
  return {
    instances: live.length,
    settling: rows.filter((row) => settling(row, now)).length,
    reports: reports(live),
    clients: devices(live),
    sizes: sizes(live),
    located: { servers: placed.length, countries: new Set(placed).size },
    versions: rankedBy(live, (row) => [row.version]),
    platforms: rankedBy(live, (row) => [platform(row.target)]),
    installs: rankedBy(live, (row) => [row.install]),
    builds: buildAges(builds, now),
    countries: ranked(tally(placed)),
    locales: rankedBy(live, (row) => unique(row.locales ?? [])),
    modules: rankedBy(live, (row) => unique(row.modules ?? [])),
    history,
    updatedAt: now,
  };
}
