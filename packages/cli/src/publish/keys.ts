import type { Catalog } from '../bundle/catalog';
import type { Bundle } from '../bundle/read';
import { signingKeyPath } from './signing';

const keyOf = (module: Catalog['modules'][number]) => module.artifacts[0]?.signature?.publicKey;

/** The one key every module of `published` is signed by, which is the only one a
 *  server that added the registry takes. None when they are signed by several,
 *  or not all of them. */
export function registryKey(published: Catalog): string | undefined {
  const keys = new Set(published.modules.map(keyOf));
  const [only] = keys;
  return keys.size === 1 ? only : undefined;
}

/** Why a server that knows `published` would refuse `bundles`: each one signed
 *  by another key than the version before it, or than the registry it joins. */
export function keyChanges(bundles: readonly Bundle[], published: Catalog): string[] {
  const keys = new Map(published.modules.map((m) => [m.id, keyOf(m)]));
  const shared = registryKey(published);
  return bundles.flatMap(({ manifest, signature }) => {
    const before = keys.get(manifest.id) ?? shared;
    const now = signature?.publicKey;
    if (!before || !now || before === now) {
      return [];
    }
    return [
      `${manifest.id} must be signed by ${before}, as what is published is, and this run signs with ${now}: a server refuses any other key. Put the private key of the first in KROMA_SIGNING_KEY, or at ${signingKeyPath()}`,
    ];
  });
}
