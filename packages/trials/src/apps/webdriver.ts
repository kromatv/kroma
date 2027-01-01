import { z } from 'zod';

const LONGEST_MS = 60_000;
const Answer = z.object({ value: z.unknown() });
const Session = z.object({ sessionId: z.string() });

/** A driver that speaks WebDriver at `url`, with one session open on an app. */
export interface Driver {
  ask(path: string, longestMs?: number): Promise<unknown>;
  tell(path: string, body: object): Promise<unknown>;
}

async function call(url: string, body?: object, longestMs = LONGEST_MS): Promise<unknown> {
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(longestMs),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}: ${text.slice(0, 300)}`);
  }
  return Answer.parse(JSON.parse(text)).value;
}

/** Whether a driver answers at `url`. */
export async function driverAnswers(url: string): Promise<boolean> {
  try {
    await call(`${url}/status`);
    return true;
  } catch {
    return false;
  }
}

/** Opens a session with what the driver asks to know in `capabilities`. */
export async function openSession(url: string, capabilities: object): Promise<Driver> {
  const opened = await call(`${url}/session`, {
    capabilities: { firstMatch: [{}], alwaysMatch: capabilities },
  });
  const session = `${url}/session/${Session.parse(opened).sessionId}`;
  return {
    ask: (path, longestMs) => call(`${session}${path}`, undefined, longestMs),
    tell: (path, body) => call(`${session}${path}`, body),
  };
}
