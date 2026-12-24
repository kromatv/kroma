import { z } from 'zod';
import type { DevModeSession, RunningCommand } from './session';

const LUNA_SEND = '/usr/bin/luna-send-pub';

const MAX_REPLY_CHARS = 64 * 1024;

export interface LunaAddress {
  service: string;
  folder?: string;
  method: string;
}

export interface LunaCall {
  address: LunaAddress;
  param: Readonly<Record<string, unknown>>;
  replies?: number;
  sessionId?: string;
  failOnFalse?: boolean;
  timeoutMs: number;
}

const LunaFailure = z.object({
  returnValue: z.literal(false),
  errorText: z.string().max(4096).optional(),
  errorMessage: z.string().max(4096).optional(),
});

/** The command line ares builds for one luna call, `-i` unless a reply count is given. */
export function lunaCommand(call: Omit<LunaCall, 'timeoutMs'>): string {
  const { service, folder = '', method } = call.address;
  const url = ['luna:/', service, folder, method].join('/');
  const mode = call.replies ? `-n ${call.replies} ` : '-i ';
  const session = call.sessionId ? `-c ${call.sessionId} ` : '';
  return `${LUNA_SEND} ${mode}${session}${url} '${JSON.stringify(call.param)}'`;
}

function jsonReplies(onReply: (reply: unknown) => void): (chunk: Buffer) => void {
  let pending = '';
  return (chunk) => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      pending += line;
      if (pending.length > MAX_REPLY_CHARS) {
        throw new Error('luna-send printed an answer too long to read');
      }
      const reply = parsed(pending);
      if (reply === undefined) {
        continue;
      }
      pending = '';
      onReply(reply);
    }
  };
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

type Decide<T> = (reply: unknown) => T | undefined;

function verdictOf<T>(call: LunaCall, decide: Decide<T>, reply: unknown): T | undefined {
  const failure = call.failOnFalse === false ? null : LunaFailure.safeParse(reply);
  if (failure?.success) {
    const why = failure.data.errorText ?? failure.data.errorMessage ?? 'no reason given';
    throw new Error(`${call.address.service} refused: ${why}`);
  }
  return decide(reply);
}

interface Listener<T> {
  call: LunaCall;
  decide: Decide<T>;
  resolve: (verdict: T) => void;
  reject: (error: unknown) => void;
}

function listen<T>(session: DevModeSession, on: Listener<T>): Promise<RunningCommand> {
  const { call, decide, resolve, reject } = on;
  const feed = jsonReplies((reply) => {
    const verdict = verdictOf(call, decide, reply);
    if (verdict !== undefined) {
      resolve(verdict);
    }
  });
  const onData = (chunk: Buffer) => {
    try {
      feed(chunk);
    } catch (error) {
      reject(error);
    }
  };
  const running = session.stream(lunaCommand(call), onData);
  const ended = (code: number) =>
    reject(new Error(`${call.address.service} ended with no answer (exit ${code})`));
  running.then(({ exited }) => exited).then(ended, reject);
  return running;
}

/**
 * Runs one luna call and settles on the first reply `decide` answers for. A
 * reply whose `returnValue` is false refuses the call, unless `failOnFalse` is
 * off; so does luna-send ending, or the time running out, before any verdict.
 */
export function lunaCall<T>(
  session: DevModeSession,
  call: LunaCall,
  decide: Decide<T>,
): Promise<T> {
  let stop: (() => void) | undefined;
  const verdict = new Promise<T>((resolve, reject) => {
    const running = listen(session, { call, decide, resolve, reject });
    const late = () => reject(new Error(`${call.address.service} gave no answer in time`));
    const timer = setTimeout(late, call.timeoutMs);
    stop = () => {
      clearTimeout(timer);
      running.then(
        (command) => command.close(),
        () => undefined,
      );
    };
  });
  return verdict.finally(() => stop?.());
}
