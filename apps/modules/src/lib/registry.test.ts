import { hexFromSri } from '@kromatv/registry';
import { expect, it, vi } from 'vitest';
import { indexResponse, moduleResponse } from './registry';
import { requestUrl } from './request-url.fixture';
import { INTEGRITY, signer } from './signer.fixture';

const ID = 'tv.kroma.demo';

function releaseServing(documents: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const file = requestUrl(input).split('/').at(-1) ?? '';
      return Response.json(documents[file] ?? []);
    }),
  );
}

it('serves the signature of every version, the newest one and the older ones', async () => {
  const { signature } = signer();
  const older = { url: 'https://dl/old.kmod', size: 9, integrity: INTEGRITY };
  const newest = { url: 'https://dl/new.kmod', size: 9, sha256: hexFromSri(INTEGRITY) };
  releaseServing({
    'modules.json': {
      modules: [
        {
          id: ID,
          name: 'Demo',
          version: '1.0.0',
          artifacts: [{ ...newest, signature: signature(ID, '1.0.0') }],
        },
      ],
    },
    'history.json': {
      schema: 1,
      modules: {
        [ID]: { '0.9.0': { artifacts: [{ ...older, signature: signature(ID, '0.9.0') }] } },
      },
    },
  });

  const index = await (await indexResponse({}, vi.fn())).json();
  const record = await (await moduleResponse(ID, {}, vi.fn())).json();

  expect(index).toMatchObject([{ artifacts: [{ signature: signature(ID, '1.0.0') }] }]);
  expect(record).toMatchObject({
    versions: {
      '1.0.0': { artifacts: [{ signature: signature(ID, '1.0.0') }] },
      '0.9.0': { artifacts: [{ signature: signature(ID, '0.9.0') }] },
    },
  });
});
