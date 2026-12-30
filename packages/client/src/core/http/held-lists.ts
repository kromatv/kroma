import { z } from 'zod';
import { readBoundedJson } from './body';

export const NOT_MODIFIED = 304;

const Entries = z.array(z.unknown());

interface HeldList {
  tag: string;
  texts: () => string[];
  read: unknown[];
}

interface ListCall {
  target: string;
  schema: z.ZodArray;
  init: RequestInit;
  first?: (entry: unknown) => void;
}

type ListRead = z.ZodSafeParseResult<unknown[]>;

interface Reading {
  read: ListRead;
  texts: HeldList['texts'];
}

/** The last answer of each call made under `hold`. */
export interface HeldLists {
  /** The answer to `call`, which `ask` sends. While the server's tag for it
   *  stays the same it is the very list given before, and nothing is parsed.
   *  Once it moves, each entry the server sent again word for word is still the
   *  object given before. */
  read(call: ListCall, ask: (init: RequestInit) => Promise<Response>): Promise<ListRead>;
}

function unlessHeld(init: RequestInit, last: HeldList | undefined): RequestInit {
  if (!last) {
    return init;
  }
  const headers = new Headers(init.headers);
  headers.set('If-None-Match', last.tag);
  return { ...init, headers };
}

const isStillHeld = (res: Response, last: HeldList): boolean =>
  res.status === NOT_MODIFIED || res.headers.get('ETag') === last.tag;

const BUSY_MS = 8;

const breath = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
    globalThis.requestIdleCallback?.(() => resolve());
  });

interface Sent extends Pick<ListCall, 'schema' | 'first'> {
  sent: unknown[];
}

/** Reads a long list a little at a time, so that the screen answers a key in between. */
async function readInTurns(list: Sent, data: unknown[] = []): Promise<ListRead> {
  const { schema, sent, first } = list;
  const until = Date.now() + BUSY_MS;
  while (data.length < sent.length && Date.now() < until) {
    const read = z.safeParse(schema.element, sent[data.length]);
    if (!read.success) {
      return schema.safeParse(sent);
    }
    data.push(read.data);
    if (first && data.length === 1) {
      first(read.data);
      break;
    }
  }
  if (data.length === sent.length) {
    return { success: true, data };
  }
  await breath();
  return readInTurns(list, data);
}

const textsOf = (sent: unknown[]) => sent.map((entry) => JSON.stringify(entry));

async function readAll(list: Sent): Promise<Reading> {
  return { read: await readInTurns(list), texts: () => textsOf(list.sent) };
}

async function readBeside(schema: z.ZodArray, sent: unknown[], last: HeldList): Promise<Reading> {
  const known = new Map<unknown, unknown>(last.texts().map((text, at) => [text, last.read[at]]));
  const texts = textsOf(sent);
  const added = texts
    .map((text, at) => ({ text, entry: sent[at] }))
    .filter(({ text }) => !known.has(text));
  const fresh = await readInTurns({ schema, sent: added.map(({ entry }) => entry) });
  if (!fresh.success) {
    return readAll({ schema, sent });
  }
  added.forEach(({ text }, at) => known.set(text, fresh.data[at]));
  const data = texts.map((text) => known.get(text));
  return { read: { success: true, data }, texts: () => texts };
}

export function createHeldLists(): HeldLists {
  const held = new Map<string, HeldList>();
  return {
    async read({ target, schema, init, first }, ask) {
      const last = held.get(target);
      const res = await ask(unlessHeld(init, last));
      if (last && isStillHeld(res, last)) {
        void res.body?.cancel();
        return { success: true, data: last.read };
      }
      const sent = Entries.safeParse(await readBoundedJson(res, target));
      if (!sent.success) {
        return sent;
      }
      const { read, texts } = last
        ? await readBeside(schema, sent.data, last)
        : await readAll({ schema, sent: sent.data, first });
      const tag = res.headers.get('ETag');
      if (tag && read.success) {
        held.set(target, { tag, texts, read: read.data });
      }
      return read;
    },
  };
}
