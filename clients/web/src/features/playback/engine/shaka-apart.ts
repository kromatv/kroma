import { FilmLine } from '#web/features/playback/engine/film-line';
import { type Listener, PieceApart } from '#web/features/playback/engine/piece-apart';
import { isApart } from '#web/shared/lib/connection/apart';

const MANIFEST = 0;

interface Request {
  method: string;
  headers: Record<string, string>;
}

type Ask = [
  uri: string,
  request: Request,
  type: number,
  onProgress: Listener['onProgress'],
  onHeaders: Listener['onHeaders'],
  config: object,
];

interface Operation {
  promise: Promise<{ data: AllowSharedBufferSource }>;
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
      new (answer: Operation['promise'], abort: () => Promise<void>): Chainable;
      aborted(): Operation;
    };
  };
}

/** Has Shaka ask for a film with `fetchApart` where that is possible, each piece
 * right after the one before it. Whatever goes wrong there is asked for again by
 * Shaka itself, which knows what to make of it. */
export function askApart({ net, util }: ShakaLibrary): FilmLine<PieceApart> {
  const line = new FilmLine((uri) => PieceApart.ask(uri));
  const usual: SchemePlugin = (...ask) => net.HttpFetchPlugin.parse(...ask);
  const apart: SchemePlugin = (...ask) => {
    const [uri, request, type] = ask;
    if (type === MANIFEST) {
      return heard(usual(...ask), line);
    }
    if (!(isWhole(request) && isApart(uri))) {
      return usual(...ask);
    }
    const piece = line.take(uri);
    const operation = new util.AbortableOperation(told(piece, ask), async () => piece.giveUp());
    return operation.chain(undefined, () =>
      piece.isGivenUp ? util.AbortableOperation.aborted() : usual(...ask),
    );
  };
  const { NetworkingEngine } = net;
  for (const scheme of ['http', 'https', 'blob']) {
    NetworkingEngine.registerScheme(
      scheme,
      apart,
      NetworkingEngine.PluginPriority.APPLICATION,
      true,
    );
  }
  return line;
}

const isWhole = ({ method, headers }: Request) =>
  method === 'GET' && Object.keys(headers).length === 0;

async function told(piece: PieceApart, ask: Ask) {
  const [originalUri, originalRequest, , onProgress, onHeaders] = ask;
  piece.tell({ onProgress, onHeaders });
  return { ...(await piece.answer), originalUri, originalRequest };
}

function heard(playlist: Operation, line: FilmLine<PieceApart>): Operation {
  playlist.promise.then(
    ({ data }) => line.listed(piecesIn(new TextDecoder().decode(data))),
    () => undefined,
  );
  return playlist;
}

const piecesIn = (playlist: string) =>
  playlist.split('\n').filter((line) => line && !line.startsWith('#'));
