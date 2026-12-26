import { hexFromSri, type HistoryVersions, type VersionHistory } from '@kromatv/registry';
import type { Catalog, Entry } from '../bundle/catalog';
import type { Signer } from '../publish/signing';

/** What a release train publishes about its modules: the newest version of each,
 *  and every version there was. */
export interface Published {
  catalog: Catalog;
  history: VersionHistory;
}

function signedEntry(entry: Entry, signer: Signer): Entry {
  const { id, version } = entry;
  const artifacts = entry.artifacts.map((artifact) => ({
    ...artifact,
    signature: artifact.signature ?? signer.signRelease({ id, version, sha256: artifact.sha256 }),
  }));
  return { ...entry, artifacts };
}

function signedVersions(id: string, versions: HistoryVersions, signer: Signer): HistoryVersions {
  const signed = Object.entries(versions).map(([version, described]) => {
    const artifacts = described.artifacts.map((artifact) => ({
      ...artifact,
      signature:
        artifact.signature ??
        signer.signRelease({ id, version, sha256: hexFromSri(artifact.integrity) }),
    }));
    return [version, { ...described, artifacts }] as const;
  });
  return Object.fromEntries(signed);
}

/** `published` with a signature on every bundle that carries none, over the
 *  checksum it was published with. For a train that starts to sign: it vouches
 *  for bundles this run did not build. */
export function signUnsigned({ catalog, history }: Published, signer: Signer): Published {
  const modules = Object.entries(history.modules).map(
    ([id, versions]) => [id, signedVersions(id, versions, signer)] as const,
  );
  return {
    catalog: { ...catalog, modules: catalog.modules.map((entry) => signedEntry(entry, signer)) },
    history: { ...history, modules: Object.fromEntries(modules) },
  };
}
