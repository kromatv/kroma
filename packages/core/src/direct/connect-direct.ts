import type { KromaClient } from '@kromatv/client';
import { type DirectOffer, DirectProof } from '@kromatv/client/server';
import { probeHealth } from '../connection/health-probe';
import { isLanBase, isLanRoute, isPublicRoute } from './lan-base';
import { isBetterWay } from './round-trip';

const LAN_TIMEOUT_MS = 1500;
const PUBLIC_TIMEOUT_MS = 5000;
const MAX_PROOF_BYTES = 1024;

/** How one attempt at a direct route ended. `far` is a public address that works
 * and that the usual one is better than (see `isBetterWay`). `unknown` is an offer that could
 * not be asked: the route in use, if any, is left as it was. */
export type DirectOutcome =
  | { kind: 'direct'; route: string }
  | { kind: 'canonical'; reason: 'no-route' | 'unreachable' | 'unproven' | 'far' }
  | { kind: 'unknown' };

const UNPROVEN: DirectOutcome = { kind: 'canonical', reason: 'unproven' };
const FAR: DirectOutcome = { kind: 'canonical', reason: 'far' };

export interface ConnectDirectOptions {
  fetch: typeof globalThis.fetch;
  /** The only side to probe: `house` for the server's private addresses,
   * `internet` for its public one. Omitted, both race. */
  through?: 'house' | 'internet';
  timeoutMs?: number;
  offer?: DirectOffer;
  routesFrom?: DirectOffer;
}

/** The offer, asked on the configured base, or null when it cannot be had. */
export async function askDirectOffer(client: KromaClient): Promise<DirectOffer | null> {
  try {
    return await client.server.direct();
  } catch {
    return null;
  }
}

/** The routes of an offer worth probing: private `http` addresses, never the
 * base the client already uses. */
export function lanRoutes(offer: DirectOffer, client: KromaClient): string[] {
  return offer.routes.filter((route) => isLanRoute(route) && route !== client.route.canonical);
}

/** The routes of an offer worth probing from the internet: `https` on a public
 * address, whose certificate the client checks, never the base the client
 * already uses. */
export function publicRoutes(offer: DirectOffer, client: KromaClient): string[] {
  return offer.routes.filter((route) => isPublicRoute(route) && route !== client.route.canonical);
}

/**
 * One attempt at a direct route to the server `client` is configured for: ask
 * the offer on the configured base, race `/api/health` on every route for the
 * same `instanceId` (each given `timeoutMs`, by default 1.5 s inside the house
 * and 5 s from the internet), then require the route that answered first to
 * return the offer's answer to its challenge. A public address must also be a
 * better way to the server than the configured base. The probes go through
 * `fetch` and carry no credential. Only a route that passes is taken; any other
 * outcome drops the direct route in use, except an offer that could not be
 * asked at all. A client already configured with a base on
 * its own network is left alone.
 *
 * `offer` is one just asked for, used as it is. `routesFrom` is an older one
 * whose routes are probed at once while a fresh challenge is asked for, which
 * keeps a browser's permission prompt inside the gesture that asked for it.
 */
export async function connectDirect(
  client: KromaClient,
  options: ConnectDirectOptions,
): Promise<DirectOutcome> {
  if (isLanBase(client.route.canonical)) {
    return { kind: 'canonical', reason: 'no-route' };
  }
  const challenge = Promise.resolve(options.offer ?? askDirectOffer(client));
  const known = options.routesFrom ?? (await challenge);
  if (!known) {
    return { kind: 'unknown' };
  }
  const routes = routesThrough(options.through, known, client);
  if (routes.length === 0) {
    return settle(client, { kind: 'canonical', reason: 'no-route' });
  }
  const probe = probeOf(options);
  const route = await firstToAnswer(routes, known.instanceId, probe);
  if (!route) {
    return settle(client, { kind: 'canonical', reason: 'unreachable' });
  }
  const offer = await challenge;
  if (!offer) {
    return { kind: 'unknown' };
  }
  const judge = { client, probe, instanceId: known.instanceId };
  return settle(client, await judged(route, offer, judge));
}

interface Probe {
  fetch: typeof globalThis.fetch;
  patience: (route: string) => number;
}

function probeOf({ fetch, timeoutMs }: ConnectDirectOptions): Probe {
  return { fetch, patience: (route) => timeoutMs ?? usualPatience(route) };
}

function usualPatience(route: string): number {
  return isPublicRoute(route) ? PUBLIC_TIMEOUT_MS : LAN_TIMEOUT_MS;
}

interface Judge {
  client: KromaClient;
  probe: Probe;
  instanceId: string;
}

async function judged(route: string, offer: DirectOffer, judge: Judge): Promise<DirectOutcome> {
  const sameServer = offer.instanceId === judge.instanceId;
  if (!sameServer || !(await answers(route, offer, judge.probe))) {
    return UNPROVEN;
  }
  return (await isNearEnough(route, judge)) ? { kind: 'direct', route } : FAR;
}

async function isNearEnough(route: string, { client, probe }: Judge): Promise<boolean> {
  if (!isPublicRoute(route)) {
    return true;
  }
  const ask = async (base: string) =>
    (await probeHealth(probe.fetch, base, probe.patience(route))) !== null;
  return isBetterWay(route, client.route.canonical, ask);
}

function routesThrough(
  through: ConnectDirectOptions['through'],
  offer: DirectOffer,
  client: KromaClient,
): string[] {
  const inHouse = through === 'internet' ? [] : lanRoutes(offer, client);
  const fromOutside = through === 'house' ? [] : publicRoutes(offer, client);
  return [...inHouse, ...fromOutside];
}

function settle(client: KromaClient, outcome: DirectOutcome): DirectOutcome {
  if (outcome.kind === 'direct') {
    client.route.useDirect(outcome.route);
  } else {
    client.route.drop();
  }
  return outcome;
}

function firstToAnswer(
  routes: readonly string[],
  instanceId: string,
  probe: Probe,
): Promise<string | null> {
  return new Promise((resolve) => {
    let left = routes.length;
    for (const route of routes) {
      void probeHealth(probe.fetch, route, probe.patience(route)).then((health) => {
        left -= 1;
        if (health?.instanceId === instanceId) {
          resolve(route);
        } else if (left === 0) {
          resolve(null);
        }
      });
    }
  });
}

async function answers(route: string, offer: DirectOffer, probe: Probe): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), probe.patience(route));
  try {
    const url = `${route}/api/server/direct/proof?nonce=${encodeURIComponent(offer.nonce)}`;
    const res = await probe.fetch(url, { signal: ctrl.signal });
    if (!res.ok) {
      return false;
    }
    const text = await res.text();
    if (text.length > MAX_PROOF_BYTES) {
      return false;
    }
    const proof = DirectProof.safeParse(JSON.parse(text));
    return proof.success && proof.data.answer === offer.answer;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
