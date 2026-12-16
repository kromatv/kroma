import type { AdminModule } from '#admin/shared/module-api/module-api';

/** A point a module answers or calls, and the instance it names, if any. */
export interface PointRef {
  point: string;
  id?: string | null;
}

/** How a chip under a module names a point: its local half and the instance,
 *  `tv.kroma.torrents/download-client` with `rqbit` as `download-client:rqbit`. */
export function pointLabel({ point, id }: PointRef): string {
  const local = point.split('/').pop() ?? point;
  return id ? `${local}:${id}` : local;
}

/** One module answering a point. */
export interface Answer {
  moduleId: string;
  name: string;
  /** The instance it answers under, when the point takes several. */
  instance?: string;
  /** Enabled AND running, so the point actually resolves to it. */
  live: boolean;
}

/** One module calling a point. */
export interface Caller {
  moduleId: string;
  name: string;
  /** Set when it asked for one specific instance rather than any. */
  instance?: string;
}

/** One point: its full name, who defined it, who answers it, and who calls it. */
export interface Point {
  name: string;
  /** The module that invented it, when one installed here declares it. A point
   *  whose definer is absent still shows: something answers or calls it. */
  definedBy?: string;
  /** The major the definer serves, for spotting a contributor built against
   *  another one. */
  version?: number;
  answers: Answer[];
  callers: Caller[];
  /** Somebody calls this and nothing live answers, so those callers are inert. */
  unanswered: boolean;
}

// A library module is never "running": its code is co-linked into another
// module, so treating it as down would be a false alarm.
function isLive(m: AdminModule): boolean {
  return m.enabled && (!m.hasSidecar || m.running);
}

type PointAt = (name: string) => Point;

function pointsAt(points: Map<string, Point>): PointAt {
  return (name) => {
    const found = points.get(name);
    if (found) {
      return found;
    }
    const fresh: Point = { name, answers: [], callers: [], unanswered: false };
    points.set(name, fresh);
    return fresh;
  };
}

function define(m: AdminModule, at: PointAt) {
  for (const d of m.definesPoints ?? []) {
    const point = at(`${m.id}/${d.name}`);
    point.definedBy = m.id;
    point.version = d.version ?? 1;
  }
}

function answer(m: AdminModule, at: PointAt) {
  const live = isLive(m);
  for (const c of m.contributes ?? []) {
    at(c.point).answers.push({ moduleId: m.id, name: m.name, instance: c.id ?? undefined, live });
  }
}

function call(m: AdminModule, at: PointAt) {
  for (const req of m.consumes ?? []) {
    at(req.point).callers.push({ moduleId: m.id, name: m.name, instance: req.id ?? undefined });
  }
}

function answered(point: Point, caller: Caller): boolean {
  return point.answers.some(
    (a) => a.live && (caller.instance == null || a.instance === caller.instance),
  );
}

/** Every point the installed modules between them declare, sorted by name. */
export function pointGraph(modules: readonly AdminModule[]): Point[] {
  const points = new Map<string, Point>();
  const at = pointsAt(points);
  for (const m of modules) {
    define(m, at);
    answer(m, at);
    call(m, at);
  }
  for (const point of points.values()) {
    point.unanswered =
      point.callers.length > 0 && !point.callers.every((caller) => answered(point, caller));
  }
  return [...points.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const named = (needle: string) => (who: { name: string }) =>
  who.name.toLowerCase().includes(needle);

/** The points whose name, or the name of a module answering or calling them,
 *  holds `query`, whatever its case. */
export function pointsMatching(points: readonly Point[], query: string): readonly Point[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return points;
  }
  const hit = named(needle);
  return points.filter((p) => hit(p) || p.answers.some(hit) || p.callers.some(hit));
}
