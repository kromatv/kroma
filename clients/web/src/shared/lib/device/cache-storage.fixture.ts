type Asked = RequestInfo | URL;

const ORIGIN = 'https://kroma.test';

const urlOf = (asked: Asked) =>
  new URL(typeof asked === 'object' && 'url' in asked ? asked.url : asked, ORIGIN).href;

function memoryCache(fetchFile: (url: string) => Promise<Response>) {
  const held = new Map<string, Response>();
  const put = async (asked: Asked, answer: Response) => void held.set(urlOf(asked), answer);
  return {
    match: async (asked: Asked) => held.get(urlOf(asked))?.clone(),
    put,
    delete: async (asked: Asked) => held.delete(urlOf(asked)),
    keys: async () => [...held.keys()].map((url) => new Request(url)),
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
  fetchFile: (url: string) => Promise<Response> = async () => new Response('file'),
) {
  const caches = new Map<string, ReturnType<typeof memoryCache>>();
  return {
    async open(name: string) {
      const cache = caches.get(name) ?? memoryCache(fetchFile);
      caches.set(name, cache);
      return cache;
    },
    delete: async (name: string) => caches.delete(name),
    /** The paths held under `name`, in the order they came. */
    async paths(name: string): Promise<string[]> {
      const held = (await caches.get(name)?.keys()) ?? [];
      return held.map(({ url }) => new URL(url).pathname);
    },
  };
}
