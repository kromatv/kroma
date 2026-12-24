import type { MiddlewareHandler } from 'hono';
import type { Collector } from './env';

// A ping is a fixed shape with two short lists in it; anything larger is not
// one of ours.
const MAX_REQUEST_BYTES = 4 * 1024;

interface Reading {
  reader: ReadableStreamDefaultReader<Uint8Array>;
  decoder: TextDecoder;
  seen: number;
  text: string;
}

async function readOn({ reader, decoder, ...read }: Reading): Promise<string | null> {
  const { done, value } = await reader.read();
  if (done) {
    return read.text;
  }
  const seen = read.seen + value.byteLength;
  if (seen > MAX_REQUEST_BYTES) {
    reader.cancel().catch(() => undefined);
    return null;
  }
  const text = read.text + decoder.decode(value, { stream: true });
  return readOn({ reader, decoder, seen, text });
}

// The body, read once and abandoned at the ceiling rather than buffered whole
// and measured afterwards, so a caller that declares no length cannot make the
// collector hold megabytes to discover it did not want them. `null` means it
// went over.
function within(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  return reader
    ? readOn({ reader, decoder: new TextDecoder(), seen: 0, text: '' })
    : Promise.resolve('');
}

// Refuse an oversized body before anything reads it: a schema cannot reject
// bytes it has not parsed, and buffering an unbounded body to discover it was
// junk is exactly the work an attacker would like the collector to do.
// A declared length is checked first because it is free, but a caller can
// simply not declare one, so the body is also counted through a ceiling and
// dropped at it, rather than buffered whole and measured afterwards.
/** The middleware that refuses a body over the ceiling, and carries the rest
 * forward as `body`: the stream is spent, and a route that asked hono for it a
 * second time would be parsing bytes nobody had counted. */
export const countedBody: MiddlewareHandler<Collector> = async (c, next) => {
  const declared = Number(c.req.header('content-length') ?? '0');
  if (declared > MAX_REQUEST_BYTES) {
    return c.json({ error: 'body too large' }, 413);
  }
  if (c.req.method === 'POST') {
    const body = await within(c.req.raw);
    if (body === null) {
      return c.json({ error: 'body too large' }, 413);
    }
    c.set('body', body);
  }
  await next();
  return undefined;
};
