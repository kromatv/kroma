import { beforeEach, describe, expect, it } from 'vitest';
import { entriesOf } from './entries';
import { UnpackedSdks } from './unpacked-sdk.fixture';

const sdks = new UnpackedSdks();

beforeEach(() => sdks.empty());

describe('entriesOf', () => {
  it('lists the shared packages of KROMA and each domain of the client', () => {
    const sdk = sdks.unpack('now', {});

    const entries = entriesOf(sdk);

    expect([...entries.keys()]).toEqual([
      '@kromatv/module-sdk',
      '@kromatv/ui/kit',
      '@kromatv/core',
      '@kromatv/client/media',
    ]);
    expect(entries.get('@kromatv/ui/kit')).toBe(`${sdk}/types/ui/src/kit.d.ts`);
  });

  it('leaves out a shared package the preset resolves nowhere', () => {
    const sdk = sdks.unpack('now', {
      files: {
        'types/module-sdk/src/shared.d.ts':
          'export declare const SHARED_MODULES: readonly ["@kromatv/core", "@kromatv/gone"];',
      },
    });

    expect([...entriesOf(sdk).keys()]).toEqual(['@kromatv/core', '@kromatv/client/media']);
  });

  it('keeps the domains when the shared list is not where it was', () => {
    const sdk = sdks.unpack('now', { files: { 'types/module-sdk/src/shared.d.ts': '' } });

    expect([...entriesOf(sdk).keys()]).toEqual(['@kromatv/client/media']);
  });
});
