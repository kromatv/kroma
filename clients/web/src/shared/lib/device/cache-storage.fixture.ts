type Asked = RequestInfo | URL;

const ORIGIN = 'https://kroma.test';

const urlOf = (asked: Asked) =>
  new URL(typeof asked === 'object' && 'url' in asked ? asked.url : asked, ORIGIN).href;

function memoryCache(fetchFile: (url: string) => Promise<Response>) {
  const held = new Map<string, Response>();
  const put = (asked: Asked, answer: Response) => {
    held.set(urlOf(asked), answer);
    return Promise.resolve();
  };
  return {
    match: (asked: Asked) => Promise.resolve(held.get(urlOf(asked))?.clone()),
    put,
    delete: (asked: Asked) => Promise.resolve(held.delete(urlOf(asked))),
    keys: () => Promise.resolve([...held.keys()].map((url) => new Request(url))),
    async addAll(files: string[]) {
      const answers = await Promise.all(files.map((file) => fetchFile(urlOf(file))));
      if (!answers.every(({ ok }) => ok)) {
        throw new TypeError('a file is missing');
      }
      await Promise.all(files.map((file, at) => put(file, answers[at] ?? Response.error())));
    },
  };
}

/** A browser's Cache Storage in memory, on `https://kroma.test`. `fetchFile`
 *  answers what `addAll` downloads. */
export function memoryCaches(
  fetchFile: (url: string) => Promise<Response> = () => Promise.resolve(new Response('file')),
) {
  const caches = new Map<string, ReturnType<typeof memoryCache>>();
  return {
    open(name: string) {
      const cache = caches.get(name) ?? memoryCache(fetchFile);
      caches.set(name, cache);
      return Promise.resolve(cache);
    },
    delete: (name: string) => Promise.resolve(caches.delete(name)),
    /** The paths held under `name`, in the order they came. */
    async paths(name: string): Promise<string[]> {
      const held = (await caches.get(name)?.keys()) ?? [];
      return held.map(({ url }) => new URL(url).pathname);
    },
  };
}
