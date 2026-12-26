import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { git } from '../git.fixture';
import { put } from '../module-files.fixture';
import { openProject } from '../project';
import { contractOf, moduleIn, repository } from './point.fixture';
import { pointProblems, pointsFindings } from './points-check';

let root = '';

const ENGINES = 'tv.acme.engines';

const engines = {
  id: ENGINES,
  definesPoints: [{ name: 'client', methods: ['add'] }],
  contributes: [{ point: `${ENGINES}/client`, id: 'builtin' }],
};

const texts = (findings: { level: string; text: string }[]) =>
  findings.map((f) => `${f.level} ${f.text}`);

beforeEach(() => {
  root = repository();
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('pointsFindings', () => {
  it('finds nothing for a definer and a peer that agree', () => {
    moduleIn(root, engines, { [ENGINES]: contractOf(ENGINES) });
    const deluge = moduleIn(
      root,
      { id: 'tv.acme.deluge', contributes: [{ point: `${ENGINES}/client`, id: 'deluge' }] },
      { [ENGINES]: contractOf(ENGINES) },
    );

    expect(pointsFindings(openProject(deluge))).toEqual([]);
  });

  it('reports a broken file once, relative to the module', () => {
    const dir = moduleIn(root, { id: 'tv.acme.deluge' });
    writeFileSync(join(dir, 'points', `${ENGINES}.json`), '{');

    expect(texts(pointsFindings(openProject(dir)))).toEqual([
      'error points/tv.acme.engines.json: not valid JSON',
    ]);
  });

  it.each([
    ['in this repository', 'server/crates/kroma/points/core.json'],
    ['the module pinned', 'modules/tv.acme.plex/points/core.json'],
  ])('reads core points against the core contract %s', (_, path) => {
    const importer = { ...contractOf('core').points.client, answers: 'every' };
    put(join(root, path), { ...contractOf('core'), points: { importer } });
    const dir = moduleIn(root, {
      id: 'tv.acme.plex',
      contributes: [{ point: 'importer', id: 'plex' }],
    });

    expect(texts(pointsFindings(openProject(dir)))).toEqual([
      'error contributes importer: this point takes no id: it answers every',
    ]);
  });

  it('holds a pin to its definer and the definer to its manifest', () => {
    moduleIn(
      root,
      { ...engines, definesPoints: [{ name: 'client' }] },
      { [ENGINES]: contractOf(ENGINES, 3) },
    );
    const deluge = moduleIn(root, { id: 'tv.acme.deluge' }, { [ENGINES]: contractOf(ENGINES) });

    expect(texts(pointsFindings(openProject(deluge)))).toEqual([
      'note points/tv.acme.engines.json client: 2 revision(s) behind; `kroma point sync` takes them',
    ]);
    expect(texts(pointsFindings(openProject(join(root, 'modules', ENGINES))))).toEqual([
      "error tv.acme.engines/client: the contract's method add is not in definesPoints",
    ]);
  });

  it('holds a definer to the contract of its latest release tag', async () => {
    const dir = moduleIn(root, engines, { [ENGINES]: contractOf(ENGINES) });
    await git(root, 'init', '-q');
    await git(root, 'add', '.');
    await git(root, 'commit', '-qm', 'one');
    await git(root, 'tag', `${ENGINES}@0.1.0`);
    await git(root, 'tag', `${ENGINES}@0.0.9`);
    const grown = contractOf(ENGINES, 1, { stats: { answer: 'json', optional: true } });
    put(join(dir, 'points', `${ENGINES}.json`), grown);

    expect(texts(pointsFindings(openProject(dir)))).toEqual([
      'error tv.acme.engines/client: changed since tv.acme.engines@0.1.0 (client/stats optional method added); bump revision',
    ]);
  });
});

describe('pointProblems', () => {
  it('prints notes and warnings, and returns the errors named after the module', () => {
    const [other, id] = ['tv.acme.lists', 'tv.acme.deluge'];
    moduleIn(root, { id: other }, { [other]: contractOf(other, 2) });
    const manifest = {
      id,
      definesPoints: [{ name: 'x' }],
      consumes: [{ point: `${ENGINES}/client` }],
    };
    const dir = moduleIn(root, manifest, { [id]: contractOf(id), [other]: contractOf(other) });

    const problems = pointProblems(openProject(dir));

    expect(problems).toEqual([
      'tv.acme.deluge: tv.acme.deluge/client: in the contract but not in definesPoints',
      'tv.acme.deluge: tv.acme.deluge/x: in definesPoints but not in the contract',
    ]);
    expect(vi.mocked(console.log).mock.calls.flat()).toEqual([
      expect.stringMatching(/warning.* no points\/tv\.acme\.engines\.json for the points of/),
      expect.stringMatching(/note.* points\/tv\.acme\.lists\.json client: 1 revision/),
    ]);
  });
});
