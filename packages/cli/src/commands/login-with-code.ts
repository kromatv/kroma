import { z } from 'zod';
import { style } from '../style';
import { Session } from './login-session';

const POLL_INTERVAL_MS = 2000;
const CODE_ROUNDS = 3;
const WEB_PROTOCOLS = new Set(['http:', 'https:']);
const NO_QUICK_CONNECT = 'this server has no Quick Connect; use --email and --password';
const REFUSALS = new Map([
  [404, NO_QUICK_CONNECT],
  [405, NO_QUICK_CONNECT],
  [429, 'too many sign-in codes are waiting on this server; try again in a few minutes'],
]);

const Pairing = z.object({
  code: z.string(),
  secret: z.string(),
  authorizeUrl: z.string().nullish(),
});
type Pairing = z.infer<typeof Pairing>;

const Poll = z.discriminatedUnion('status', [
  z.object({ status: z.literal('pending') }),
  z.object({ status: z.literal('expired') }),
  Session.extend({ status: z.literal('authorized') }),
]);

/** What the code sign-in reaches outside itself through. */
export interface CodeLoginDeps {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<unknown>;
  openBrowser: (url: string) => void;
  print: (line: string) => void;
}

interface Flow extends CodeLoginDeps {
  server: string;
}

async function refusal(res: Response): Promise<Error> {
  const known = REFUSALS.get(res.status);
  if (known) {
    return new Error(known);
  }
  return new Error(`could not get a sign-in code (${res.status}): ${(await res.text()).trim()}`);
}

async function initiate(flow: Flow, prevSecret?: string): Promise<Pairing> {
  const res = await flow.fetch(`${flow.server}/api/auth/quickconnect/initiate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prevSecret }),
  });
  if (!res.ok) {
    throw await refusal(res);
  }
  return Pairing.parse(await res.json());
}

async function approval(flow: Flow, secret: string): Promise<Session | undefined> {
  await flow.sleep(POLL_INTERVAL_MS);
  const res = await flow.fetch(`${flow.server}/api/auth/quickconnect/poll`, {
    headers: { 'x-kroma-pairing-secret': secret },
  });
  if (!res.ok) {
    throw new Error(`waiting for approval failed (${res.status})`);
  }
  const answer = Poll.parse(await res.json());
  if (answer.status === 'pending') {
    return approval(flow, secret);
  }
  return answer.status === 'authorized' ? answer : undefined;
}

function webLink(flow: Flow, pairing: Pairing): string {
  const named =
    pairing.authorizeUrl ?? `${flow.server}/connect?code=${encodeURIComponent(pairing.code)}`;
  const url = URL.parse(named);
  if (!url || !WEB_PROTOCOLS.has(url.protocol)) {
    throw new Error('the server answered a sign-in link that is not a web address');
  }
  return url.href;
}

function show(flow: Flow, pairing: Pairing): string {
  const link = webLink(flow, pairing);
  flow.print(`open ${style.cyan(link)} and approve the code ${style.bold(pairing.code)}`);
  return link;
}

async function untilApproved(flow: Flow, pairing: Pairing, round: number): Promise<Session> {
  const session = await approval(flow, pairing.secret);
  if (session) {
    return session;
  }
  if (round >= CODE_ROUNDS) {
    throw new Error('the code expired before anyone approved it; run kroma login again');
  }
  const next = await initiate(flow, pairing.secret);
  flow.print('that code expired; here is a new one');
  show(flow, next);
  return untilApproved(flow, next, round + 1);
}

/** Signs in without a password: shows a Quick Connect code and the page that
 *  approves it, then waits for a signed-in account to approve it there. A code
 *  that expires first is replaced, three codes at most. */
export async function loginWithCode(server: string, deps: CodeLoginDeps): Promise<Session> {
  const flow = { ...deps, server };
  const pairing = await initiate(flow);
  const link = show(flow, pairing);
  flow.print('the account that approves needs settings.manage to install modules');
  flow.print('waiting for approval (Ctrl+C to cancel)');
  flow.openBrowser(link);
  return untilApproved(flow, pairing, 1);
}
