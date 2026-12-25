import { oneAfterTheOther, type Turn } from '#web/features/playback/engine/one-after-the-other';
import { fetchApart, isApart } from '#web/shared/lib/connection/apart';

const MANIFEST = 0;
const TOLD_EVERY_MS = 100;

interface Request {
  method: string;
  headers: Record<string, string>;
}

type Headers = Record<string, string>;
type OnProgress = (ms: number, bytes: number, left: number) => void;
type Ask = [
  uri: string,
  request: Request,
  type: number,
  onProgress: OnProgress,
  onHeaders: (headers: Headers) => void,
  config: object,
];

interface Operation {
  promise: Promise<unknown>;
  abort(): Promise<unknown>;
}

interface Chainable extends Operation {
  chain(onSuccess: undefined, onError: () => Operation): Operation;
}

type SchemePlugin = (...ask: Ask) => Operation;

/** The slice of the Shaka library `askApart` changes. */
export interface ShakaLibrary {
  net: {
    HttpFetchPlugin: { parse(...ask: Ask): Operation };
    NetworkingEngine: {
      PluginPriority: { APPLICATION: number };
      registerScheme(
        ...scheme: [name: string, plugin: SchemePlugin, priority: number, tellsProgress: boolean]
      ): void;
    };
  };
  util: {
    AbortableOperation: {
      new (answer: Promise<unknown>, abort: () => Promise<void>): Chainable;
      aborted(): Operation;
    };
  };
}

/** Has Shaka ask for a film with `fetchApart` where that is possible. Whatever goes
 * wrong there is asked for again by Shaka itself, which knows what to make of it. */
export function askApart({ net, util }: ShakaLibrary): void {
  const nextTurn = oneAfterTheOther();
  const usual: SchemePlugin = (...ask) => net.HttpFetchPlugin.parse(...ask);
  const apart: SchemePlugin = (...ask) => {
    const [uri, { method }, type] = ask;
    if (method !== 'GET' || type === MANIFEST || !isApart(uri)) {
      return usual(...ask);
    }
    const asking = new AbortController();
    const download = nextTurn((turn) => downloaded(ask, turn, asking.signal));
    const operation = new util.AbortableOperation(download, () => Promise.resolve(asking.abort()));
    return operation.chain(undefined, () =>
      asking.signal.aborted ? util.AbortableOperation.aborted() : usual(...ask),
    );
  };
  const { NetworkingEngine } = net;
  for (const scheme of ['http', 'https']) {
    NetworkingEngine.registerScheme(
      scheme,
      apart,
      NetworkingEngine.PluginPriority.APPLICATION,
      true,
    );
  }
}

async function downloaded(ask: Ask, turn: Turn, signal: AbortSignal) {
  signal.throwIfAborted();
  const [uri, request, , onProgress, onHeaders] = ask;
  const response = await fetchApart(uri, { signal, headers: request.headers });
  if (!(response.ok && response.body)) {
    throw new Error(`the server answered ${response.status}`);
  }
  const headers = Object.fromEntries(response.headers);
  onHeaders(headers);
  const size = Number(headers['content-length']);
  turn.answered(size);
  const tell: OnProgress = (ms, bytes, left) => {
    onProgress(ms, bytes, left);
    turn.took(bytes);
  };
  const body = response.body.pipeThrough(telling(tell, size));
  return {
    uri: response.url,
    originalUri: uri,
    data: await new Response(body).arrayBuffer(),
    status: response.status,
    headers,
    originalRequest: request,
  };
}

function telling(onProgress: OnProgress, size: number) {
  const since = { at: Date.now(), bytes: 0, left: size || 0 };
  const tell = () => {
    const now = Date.now();
    onProgress(now - since.at, since.bytes, Math.max(0, since.left));
    since.at = now;
    since.bytes = 0;
  };
  return new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform: (chunk, onward) => {
      since.bytes += chunk.length;
      since.left -= chunk.length;
      onward.enqueue(chunk);
      if (Date.now() - since.at > TOLD_EVERY_MS) {
        tell();
      }
    },
    flush: tell,
  });
}
