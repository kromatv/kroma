import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { put } from '../module-files.fixture';
import { contractOf, moduleIn, repository } from './point.fixture';
import { manifestEntries, pointAdd, pointSync } from './point';
import { catalogOf } from './published-contract.fixture';
import { PointsFile } from '@kromatv/registry';

let root = '';

const ENGINES = 'tv.acme.engines';

function said(): string {
  return [...vi.mocked(console.log).mock.calls, ...vi.mocked(console.error).mock.calls]
    .flat()
    .join('\n');
}

const pinOf = (dir: string) => readFileSync(join(dir, 'points', `${ENGINES}.json`), 'utf8');

beforeEach(() => {
  root = repository();
  catalogOf({});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('manifestEntries', () => {
  it('asks a named point for an id and gives the major to both verbs', () => {
    const file = PointsFile.parse(contractOf(ENGINES));

    expect(manifestEntries(file)).toEqual([
      'contributes: { "point": "tv.acme.engines/client", "version": 1, "id": "<your id>" }',
      'consumes:    { "point": "tv.acme.engines/client", "version": "^1" }',
    ]);
  });

  it('asks no id of a point every module answers', () => {
    const { points, ...contract } = contractOf(ENGINES);
    const client = { ...points.client, answers: 'every' };

    const entries = manifestEntries(PointsFile.parse({ ...contract, points: { client } }));

    expect(entries[0]).toBe('contributes: { "point": "tv.acme.engines/client", "version": 1 }');
  });

  it('gives each slot the contract opens a ui entry to fill it', () => {
    const slot = { kind: 'panel', version: 1, revision: 1, props: 'Ref' };
    const file = PointsFile.parse({ ...contractOf(ENGINES), slots: { 'client.settings': slot } });

    expect(manifestEntries(file).at(-1)).toBe(
      'ui:          { "tv.acme.engines/client.settings": [{ "id": "<your id>" }] }',
    );
  });
});

describe('pointAdd', () => {
  it('pins a byte-for-byte copy of the definer in this repository', async () => {
    const definer = moduleIn(root, { id: ENGINES }, { [ENGINES]: contractOf(ENGINES) });
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' });

    const code = await pointAdd({ definer: ENGINES, cwd: deluge });

    expect(code).toBe(0);
    expect(pinOf(deluge)).toBe(pinOf(definer));
    expect(said()).toContain('"id": "<your id>"');
  });

  it('pins what the definer published when neither this repository nor the SDK has it', async () => {
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' });
    catalogOf({ [ENGINES]: contractOf(ENGINES, 3) });

    await pointAdd({ definer: ENGINES, cwd: deluge });

    expect(JSON.parse(pinOf(deluge)).points.client.revision).toBe(3);
    expect(said()).toContain('from tv.acme.engines 0.1.0');
  });

  it('takes the file from a path when told to', async () => {
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' });
    put(join(root, 'elsewhere.json'), contractOf(ENGINES, 4));

    await pointAdd({ definer: ENGINES, from: '../../elsewhere.json', cwd: deluge });

    expect(JSON.parse(pinOf(deluge)).points.client.revision).toBe(4);
  });

  it('takes the file from an https URL when told to', async () => {
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(contractOf(ENGINES, 2)))),
    );

    await pointAdd({ definer: ENGINES, from: 'https://acme.test/engines.json', cwd: deluge });

    expect(JSON.parse(pinOf(deluge)).points.client.revision).toBe(2);
  });

  it('refuses a URL that does not answer', async () => {
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404, statusText: 'Not Found' })),
    );

    await expect(
      pointAdd({ definer: ENGINES, from: 'https://acme.test/engines.json', cwd: deluge }),
    ).rejects.toThrow('404 Not Found');
  });

  it('refuses a definer it has no contract for, its own id, and a file of another definer', async () => {
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' });
    put(join(root, 'other.json'), contractOf('tv.acme.other'));

    await expect(pointAdd({ definer: ENGINES, cwd: deluge })).rejects.toThrow('pass --from');
    await expect(pointAdd({ definer: 'tv.acme.deluge', cwd: deluge })).rejects.toThrow(
      'is the source',
    );
    await expect(
      pointAdd({ definer: ENGINES, from: join(root, 'other.json'), cwd: deluge }),
    ).rejects.toThrow('is the contract of tv.acme.other');
  });

  it('refuses a contract that does not hold together', async () => {
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' });
    const broken = { ...contractOf(ENGINES), types: {} };
    put(join(root, 'broken.json'), broken);
    writeFileSync(join(root, 'garbage.json'), '{');

    await expect(
      pointAdd({ definer: ENGINES, from: join(root, 'broken.json'), cwd: deluge }),
    ).rejects.toThrow('no type is named "Ref"');
    await expect(
      pointAdd({ definer: ENGINES, from: join(root, 'garbage.json'), cwd: deluge }),
    ).rejects.toThrow('not valid JSON');
  });
});

describe('pointSync', () => {
  it('takes an additive revision from the definer', async () => {
    const optional = { stats: { answer: 'json', optional: true } };
    const definer = moduleIn(
      root,
      { id: ENGINES },
      { [ENGINES]: contractOf(ENGINES, 2, optional) },
    );
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' }, { [ENGINES]: contractOf(ENGINES) });

    const code = await pointSync({ cwd: deluge });

    expect(code).toBe(0);
    expect(pinOf(deluge)).toBe(pinOf(definer));
  });

  it('takes the revision the definer published when its source is not here', async () => {
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' }, { [ENGINES]: contractOf(ENGINES) });
    catalogOf({ [ENGINES]: contractOf(ENGINES, 2) });

    const code = await pointSync({ cwd: deluge });

    expect(code).toBe(0);
    expect(JSON.parse(pinOf(deluge)).points.client.revision).toBe(2);
  });

  it('refuses a breaking refresh unless told to take a major, then names the move', async () => {
    const next = {
      ...contractOf(ENGINES),
      points: { client: { ...contractOf(ENGINES).points.client, version: 2 } },
    };
    moduleIn(root, { id: ENGINES }, { [ENGINES]: next });
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' }, { [ENGINES]: contractOf(ENGINES) });

    const refused = await pointSync({ cwd: deluge });
    const before = pinOf(deluge);
    const taken = await pointSync({ cwd: deluge, major: true });

    expect([refused, taken]).toEqual([1, 0]);
    expect(JSON.parse(before).points.client.version).toBe(1);
    expect(said()).toContain('tv.acme.engines/client: version 1 -> 2 in module.json');
  });

  it("leaves a pin with no source, a current pin and the module's own file alone", async () => {
    const own = contractOf('tv.acme.deluge');
    moduleIn(root, { id: ENGINES }, { [ENGINES]: contractOf(ENGINES) });
    const deluge = moduleIn(
      root,
      { id: 'tv.acme.deluge' },
      {
        [ENGINES]: contractOf(ENGINES),
        'tv.acme.gone': contractOf('tv.acme.gone'),
        'tv.acme.deluge': own,
      },
    );

    expect(await pointSync({ cwd: deluge })).toBe(0);
    expect(existsSync(join(deluge, 'points', 'tv.acme.gone.json'))).toBe(true);
  });

  it('reports a pin that does not hold together', async () => {
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' });
    writeFileSync(join(deluge, 'points', `${ENGINES}.json`), '[]');

    expect(await pointSync({ cwd: deluge })).toBe(1);
    expect(said()).toContain('tv.acme.engines.json');
  });
});
