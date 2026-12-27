import { createHash } from 'node:crypto';
import { tarRead, toTar } from '../bundle/tar';
import { loadPublished } from './published';
import { POINTS_DIR, parseContract, type ReadContract } from '../point-files';

interface Download {
  url: string;
  sha256: string;
}

async function bundleOf({ url, sha256 }: Download): Promise<Uint8Array> {
  const response = await fetch(url, { headers: { 'user-agent': 'kroma-cli' } });
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error(`${url} is not the bundle the catalog names: its checksum differs`);
  }
  return bytes;
}

/** The contract in the newest bundle of `definer` the official catalog names.
 *  `null` when the catalog has no such module, or its bundle carries none. */
export async function publishedContract(definer: string): Promise<ReadContract | null> {
  const { modules } = await loadPublished();
  const entry = modules.find((module) => module.id === definer);
  if (!entry) {
    return null;
  }
  const own = tarRead(toTar(await bundleOf(entry)), `${POINTS_DIR}/${definer}.json`);
  return own && parseContract(`${definer} ${entry.version}`, new TextDecoder().decode(own));
}
