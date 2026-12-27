import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';
import { packBundle } from '../bundle/pack';
import { readBundles, toEntries } from '../bundle/read';
import { openProject } from '../project';
import { moduleIn, repository } from './point.fixture';

const CATALOG = 'https://modules.kroma.tv/modules.json';

type Bytes = Uint8Array<ArrayBuffer>;

const NOT_FOUND = { status: 404, statusText: 'Not Found' };

/** Answers `fetch` as the official catalog and the bundles it names, one per
 *  definer of `contracts`; `tamper` changes the bytes a bundle answers with. */
export function catalogOf(
  contracts: Record<string, unknown>,
  tamper: (bytes: Bytes) => Bytes = (bytes) => bytes,
): void {
  const root = repository();
  const outDir = mkdtempSync(join(tmpdir(), 'kroma-catalog-'));
  for (const [definer, contract] of Object.entries(contracts)) {
    const dir = moduleIn(root, { id: definer }, contract ? { [definer]: contract } : {});
    packBundle({ project: openProject(dir), binPath: null, feDir: null, outDir });
  }
  const modules = toEntries(readBundles(outDir), () => 'https://acme.test');
  const files = new Map<string, string | Bytes>([
    [CATALOG, JSON.stringify({ schema: 2, modules })],
    ...modules.map(({ url, file }): [string, Bytes] => [
      url,
      tamper(Uint8Array.from(readFileSync(join(outDir, file)))),
    ]),
  ]);
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const body = files.get(url);
      return Promise.resolve(body === undefined ? new Response('', NOT_FOUND) : new Response(body));
    }),
  );
}
