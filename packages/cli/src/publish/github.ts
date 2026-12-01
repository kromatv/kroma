import { z } from 'zod';

const API = 'https://api.github.com';
const UPLOADS = 'https://uploads.github.com';

const Asset = z.object({
  id: z.number(),
  name: z.string(),
  url: z.string(),
  digest: z.string().nullish(),
});
export type ReleaseAsset = z.infer<typeof Asset>;

const Release = z.object({ id: z.number(), html_url: z.string(), assets: z.array(Asset) });
export type Release = z.infer<typeof Release>;

const Pages = z.object({
  html_url: z.string(),
  build_type: z.string().nullish(),
  source: z.object({ branch: z.string(), path: z.string() }).nullish(),
});
export type Pages = z.infer<typeof Pages>;

const Ref = z.object({ object: z.object({ sha: z.string() }) });
const Commit = z.object({ sha: z.string(), tree: z.object({ sha: z.string() }) });
const Sha = z.object({ sha: z.string() });
const Failure = z.object({ message: z.string() });

/** A file of a release, by the name it is downloaded under. */
export interface Upload {
  name: string;
  bytes: Uint8Array;
}

/** One commit's worth of files on one branch. */
export interface Change {
  branch: string;
  files: ReadonlyMap<string, string>;
  message: string;
}

/** The calls `kroma publish` makes on one repository. `commit` writes the files
 *  over what the branch holds, and creates the branch with no parent when it
 *  does not exist yet. */
export interface GitHub {
  readonly repo: string;
  release(tag: string): Promise<Release | null>;
  createRelease(tag: string, name: string, body: string): Promise<Release>;
  upload(release: Release, file: Upload): Promise<void>;
  download(asset: ReleaseAsset): Promise<Uint8Array>;
  readFile(branch: string, path: string): Promise<string | null>;
  commit(change: Change): Promise<string>;
  pages(): Promise<Pages | null>;
  enablePages(branch: string): Promise<Pages>;
}

interface Call {
  method?: string;
  url: string;
  body?: unknown;
  accept?: string;
}

interface Repo {
  name: string;
  send: (call: Call) => Promise<Response>;
}

function headersFor(call: Call, token: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {
    accept: call.accept ?? 'application/vnd.github+json',
    'user-agent': 'kroma-cli',
    'x-github-api-version': '2022-11-28',
  };
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  if (call.body instanceof Uint8Array) {
    headers['content-type'] = 'application/octet-stream';
  } else if (call.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  return headers;
}

function bodyOf(call: Call): BodyInit | undefined {
  if (call.body === undefined) {
    return undefined;
  }
  return call.body instanceof Uint8Array ? Uint8Array.from(call.body) : JSON.stringify(call.body);
}

async function failure(call: Call, res: Response): Promise<Error> {
  const parsed = Failure.safeParse(await res.json().catch(() => null));
  const detail = parsed.success ? `: ${parsed.data.message}` : '';
  return new Error(`GitHub ${call.method ?? 'GET'} ${call.url}: HTTP ${res.status}${detail}`);
}

async function ok(repo: Repo, call: Call): Promise<Response> {
  const res = await repo.send(call);
  if (!res.ok) {
    throw await failure(call, res);
  }
  return res;
}

async function json<T>(repo: Repo, call: Call, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(await (await ok(repo, call)).json());
}

async function maybe<T>(
  repo: Repo,
  call: Call,
  read: (res: Response) => Promise<T>,
): Promise<T | null> {
  const res = await repo.send(call);
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw await failure(call, res);
  }
  return read(res);
}

const at = (repo: Repo, path: string) => `${API}/repos/${repo.name}${path}`;

async function headOf(repo: Repo, branch: string) {
  const sha = await maybe(
    repo,
    { url: at(repo, `/git/ref/heads/${branch}`) },
    async (r) => Ref.parse(await r.json()).object.sha,
  );
  if (!sha) {
    return null;
  }
  const commit = await json(repo, { url: at(repo, `/git/commits/${sha}`) }, Commit);
  return { sha, tree: commit.tree.sha };
}

async function writeCommit(repo: Repo, change: Change, head: { sha: string; tree: string } | null) {
  const tree = [...change.files].map(([path, content]) => ({
    path,
    mode: '100644',
    type: 'blob',
    content,
  }));
  const written = await json(
    repo,
    { method: 'POST', url: at(repo, '/git/trees'), body: { base_tree: head?.tree, tree } },
    Sha,
  );
  const parents = head ? [head.sha] : [];
  const body = { message: change.message, tree: written.sha, parents };
  return json(repo, { method: 'POST', url: at(repo, '/git/commits'), body }, Sha);
}

async function commitFiles(repo: Repo, change: Change): Promise<string> {
  const head = await headOf(repo, change.branch);
  const { sha } = await writeCommit(repo, change, head);
  const move: Call = head
    ? { method: 'PATCH', url: at(repo, `/git/refs/heads/${change.branch}`), body: { sha } }
    : {
        method: 'POST',
        url: at(repo, '/git/refs'),
        body: { ref: `refs/heads/${change.branch}`, sha },
      };
  await ok(repo, move);
  return sha;
}

function findRelease(repo: Repo, tag: string) {
  const url = at(repo, `/releases/tags/${encodeURIComponent(tag)}`);
  return maybe(repo, { url }, async (r) => Release.parse(await r.json()));
}

function createRelease(repo: Repo, release: { tag: string; name: string; body: string }) {
  const body = { tag_name: release.tag, name: release.name, body: release.body };
  return json(repo, { method: 'POST', url: at(repo, '/releases'), body }, Release);
}

async function upload(repo: Repo, release: Release, file: Upload): Promise<void> {
  const name = encodeURIComponent(file.name);
  const url = `${UPLOADS}/repos/${repo.name}/releases/${release.id}/assets?name=${name}`;
  await ok(repo, { method: 'POST', url, body: file.bytes });
}

async function download(repo: Repo, asset: ReleaseAsset): Promise<Uint8Array> {
  const res = await ok(repo, { url: asset.url, accept: 'application/octet-stream' });
  return new Uint8Array(await res.arrayBuffer());
}

function readFile(repo: Repo, branch: string, path: string) {
  const url = at(repo, `/contents/${path}?ref=${encodeURIComponent(branch)}`);
  return maybe(repo, { url, accept: 'application/vnd.github.raw+json' }, (r) => r.text());
}

function enablePages(repo: Repo, branch: string) {
  const body = { build_type: 'legacy', source: { branch, path: '/' } };
  return json(repo, { method: 'POST', url: at(repo, '/pages'), body }, Pages);
}

/** The one call the client makes to reach GitHub; `fetch` unless a test stands in. */
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface GitHubOptions {
  repo: string;
  token?: string;
  fetcher?: Fetcher;
}

/** {@link GitHub} over the REST API, signed with `token` when there is one. */
export function restGitHub(options: GitHubOptions): GitHub {
  const fetcher: Fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
  const repo: Repo = {
    name: options.repo,
    send: (call) =>
      fetcher(call.url, {
        method: call.method ?? 'GET',
        headers: headersFor(call, options.token),
        body: bodyOf(call),
        redirect: 'follow',
      }),
  };
  return {
    repo: options.repo,
    release: (tag) => findRelease(repo, tag),
    createRelease: (tag, name, body) => createRelease(repo, { tag, name, body }),
    upload: (release, file) => upload(repo, release, file),
    download: (asset) => download(repo, asset),
    readFile: (branch, path) => readFile(repo, branch, path),
    commit: (change) => commitFiles(repo, change),
    pages: () => maybe(repo, { url: at(repo, '/pages') }, async (r) => Pages.parse(await r.json())),
    enablePages: (branch) => enablePages(repo, branch),
  };
}
