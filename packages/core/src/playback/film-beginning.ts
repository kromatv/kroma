import { z } from 'zod';
import { CUSHION_SEC } from './playback-buffer';

const LENGTH_BYTES = 4;
const MOST_CONTENTS_BYTES = 256 * 1024;

const FileEntry = z.object({
  name: z.string(),
  seconds: z.number().nonnegative(),
  size: z.number().int().nonnegative(),
});

const Contents = z.object({ files: z.tuple([FileEntry], FileEntry) });

type FileEntry = z.infer<typeof FileEntry>;

type Take = (size: number) => Promise<Blob>;

/** The first seconds of a film, read while they arrive. */
export interface FilmBeginning {
  /** Where the playlist is asked for from then on: what its entries are relative to. */
  from: string;
  /** The playlist. */
  text: string;
  /** Hands over the file at `uri` once it is in, or `null` where it is not coming. */
  take: (uri: string) => Promise<Blob | null>;
  /** Settles once the film can start and not stop before its cushion is in.
   * Rejects when the rest never came. */
  startable: Promise<void>;
}

interface Arrival {
  address: string;
  seconds: number;
  file: Promise<Blob>;
}

/** Reads what the server answers `hlsBeginningUrl` with. */
export async function readBeginning(response: Response): Promise<FilmBeginning> {
  if (!response.body) {
    throw new Error('the beginning of the film has no body');
  }
  const take = taking(response.body);
  const { files } = await readContents(take);
  const [playlist, ...film] = files;
  const from = new URL(playlist.name, response.url).href;
  const text = await (await take(playlist.size)).text();
  const arrivals = arriving(film, { take, from });
  const startable = enough(arrivals);
  startable.catch(() => undefined);
  return { from, text, startable, take: handingOver(arrivals) };
}

async function readContents(take: Take): Promise<z.infer<typeof Contents>> {
  const length = new DataView(await (await take(LENGTH_BYTES)).arrayBuffer()).getUint32(0);
  if (length > MOST_CONTENTS_BYTES) {
    throw new Error('the beginning of the film lists too much');
  }
  return Contents.parse(JSON.parse(await (await take(length)).text()));
}

const placeOf = (uri: string) => uri.split('?', 1)[0] ?? uri;

function arriving(
  film: readonly FileEntry[],
  { take, from }: { take: Take; from: string },
): Arrival[] {
  let last: Promise<unknown> = Promise.resolve();
  return film.map(({ name, seconds, size }) => {
    const file = last.then(() => take(size));
    file.catch(() => undefined);
    last = file;
    return { address: placeOf(new URL(name, from).href), seconds, file };
  });
}

function handingOver(arrivals: readonly Arrival[]): FilmBeginning['take'] {
  const coming = new Map(arrivals.map(({ address, file }) => [address, file]));
  return async (uri) => {
    const address = placeOf(uri);
    const file = coming.get(address);
    coming.delete(address);
    return (await file?.catch(() => null)) ?? null;
  };
}

/** Settles once what is missing of the cushion arrives before the film that is in
 * has played, coming on at the speed it came so far. */
async function enough(
  [next, ...rest]: readonly Arrival[],
  received = 0,
  since = performance.now(),
): Promise<void> {
  if (!next) {
    return undefined;
  }
  await next.file;
  const film = received + next.seconds;
  const elapsed = (performance.now() - since) / 1000;
  const lasts = film > 0 && film * (elapsed + film) >= CUSHION_SEC * elapsed;
  return lasts ? undefined : enough(rest, film, since);
}

function taking(body: ReadableStream<Uint8Array<ArrayBuffer>>): Take {
  const reader = body.getReader();
  let chunks: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  const fill = async (size: number): Promise<void> => {
    if (length >= size) {
      return undefined;
    }
    const { done, value } = await reader.read();
    if (done) {
      throw new Error('the beginning of the film was cut short');
    }
    chunks.push(value);
    length += value.length;
    return fill(size);
  };
  return async (size) => {
    await fill(size);
    const last = chunks.pop() ?? new Uint8Array();
    const cut = last.length - (length - size);
    const file = new Blob([...chunks, last.subarray(0, cut)]);
    chunks = [last.subarray(cut)];
    length -= size;
    return file;
  };
}
