import { describe, expect, it } from 'vitest';
import { Catalog } from '../bundle/catalog';
import { registryKey } from './keys';

const FIRST = `ed25519-${'A'.repeat(43)}=`;
const SECOND = `ed25519-${'B'.repeat(43)}=`;

const signedBy = (publicKey: string) => ({ publicKey, value: `${'C'.repeat(86)}==` });

function published(id: string, artifact: Record<string, unknown> | null) {
  const bundle = { file: `${id}.kmod`, url: `https://a.test/${id}.kmod`, size: 1, sha256: 'ab' };
  const artifacts = artifact ? [{ ...bundle, contentHash: 'cd', ...artifact }] : [];
  return { schemaVersion: 3, id, name: id, version: '0.1.0', ...bundle, artifacts };
}

const catalog = (...modules: unknown[]) => Catalog.parse({ schema: 2, modules });

describe('registryKey', () => {
  it('is the key every published module is signed by', () => {
    const key = registryKey(
      catalog(
        published('tv.acme.notes', { signature: signedBy(FIRST) }),
        published('tv.acme.diary', { signature: signedBy(FIRST) }),
      ),
    );

    expect(key).toBe(FIRST);
  });

  it.each([
    { what: 'nothing is published', modules: [] },
    {
      what: 'two keys signed what is published',
      modules: [
        published('tv.acme.notes', { signature: signedBy(FIRST) }),
        published('tv.acme.diary', { signature: signedBy(SECOND) }),
      ],
    },
    {
      what: 'one module is not signed',
      modules: [
        published('tv.acme.notes', { signature: signedBy(FIRST) }),
        published('tv.acme.diary', {}),
      ],
    },
    {
      what: 'one module has no bundle',
      modules: [
        published('tv.acme.notes', { signature: signedBy(FIRST) }),
        published('tv.acme.diary', null),
      ],
    },
  ])('is none when $what', ({ modules }) => {
    expect(registryKey(catalog(...modules))).toBeUndefined();
  });
});
