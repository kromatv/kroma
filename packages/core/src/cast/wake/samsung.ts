import type { CastWakeStep } from '@kromatv/client/cast';
import { z } from 'zod';
import { awaited, parsed } from './frames';
import { knownAt, openHeld, remember } from './held';
import {
  type LanSocket,
  sendPacket,
  type WakeAnswer,
  type WakeReach,
  type WakeResult,
} from './reach';

type SamsungStep = Extract<CastWakeStep, { type: 'samsung' }>;

const HTTP_PORT = 8001;
const REMOTE_PORT = 8002;
// "KROMA" in base64, as the set wants it.
const NAME = 'S1JPTUE=';
const POWER_KEY = 'KEY_POWER';
const NOT_FOUND = 404;
// Time for somebody to accept the prompt the set shows the first time.
const PAIR_WITHIN_MS = 60_000;
const ANSWER_WITHIN_MS = 8000;
// The set drops a key it is still reading when the socket closes.
const KEY_LANDING_MS = 600;
const REFUSALS = new Set(['ms.channel.unauthorized', 'ms.channel.timeOut']);

const Info = z.object({
  device: z.object({ PowerState: z.string().optional() }),
});

// A string on one firmware, a number on another.
const Greeting = z.object({
  event: z.string(),
  data: z.object({ token: z.union([z.string(), z.number()]).optional() }).optional(),
});

function inStandby(answer: WakeAnswer): boolean {
  const info = Info.safeParse(parsed(answer.text));
  return info.success && info.data.device.PowerState?.toLowerCase() === 'standby';
}

function remoteUrl(address: string, token: string | null): string {
  const url = `wss://${address}:${REMOTE_PORT}/api/v2/channels/samsung.remote.control`;
  const query = `name=${encodeURIComponent(NAME)}`;
  return token ? `${url}?${query}&token=${encodeURIComponent(token)}` : `${url}?${query}`;
}

// The greeting carries the token to send back the next time.
function welcomed(frame: unknown): { token: string | null } | undefined {
  const greeting = Greeting.safeParse(frame);
  if (!greeting.success) {
    return undefined;
  }
  if (REFUSALS.has(greeting.data.event)) {
    throw new Error('refused');
  }
  if (greeting.data.event !== 'ms.channel.connect') {
    return undefined;
  }
  const token = greeting.data.data?.token;
  return { token: token === undefined ? null : String(token) };
}

function pressing(key: string): string {
  return JSON.stringify({
    method: 'ms.remote.control',
    params: { Cmd: 'Click', DataOfCmd: key, Option: 'false', TypeOfRemote: 'SendRemoteKey' },
  });
}

function landed(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, KEY_LANDING_MS);
  });
}

async function press(socket: LanSocket, withinMs: number): Promise<string | null> {
  const { token } = await awaited(socket, withinMs, welcomed);
  await socket.send(pressing(POWER_KEY));
  await landed();
  return token;
}

async function powerOn(address: string, reach: WakeReach): Promise<WakeResult> {
  const known = await knownAt(address, reach);
  const held = await openHeld(reach, { address, known }, (token) =>
    remoteUrl(address, token),
  ).catch(() => null);
  if (!held) {
    return 'needsPower';
  }
  try {
    const given = await press(held.socket, held.known.given ? ANSWER_WITHIN_MS : PAIR_WITHIN_MS);
    await remember(reach, { address, held, given });
    return 'asked';
  } catch {
    return 'needsPower';
  } finally {
    held.socket.close();
  }
}

/** One pass over a Samsung set. In standby it keeps its network on and
 * answers, so it is switched on by the power key. Once it is on, or showing
 * art, it is asked for the app. A set that does not answer at all gets the
 * packet. */
export async function samsung(step: SamsungStep, reach: WakeReach): Promise<WakeResult> {
  const base = `http://${step.address}:${HTTP_PORT}/api/v2`;
  const info = await reach.http('GET', `${base}/`);
  if (!info) {
    return sendPacket(step.mac, reach);
  }
  if (inStandby(info)) {
    return powerOn(step.address, reach);
  }
  const launched = await reach.http('POST', `${base}/applications/${step.appId}`);
  return launched?.status === NOT_FOUND ? 'refused' : 'asked';
}
