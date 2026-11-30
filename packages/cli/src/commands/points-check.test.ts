import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

function git(...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root });
}

const texts = (findings: { level: string; text: string }[]) =>
  findings.map((f) => `${f.level} ${f.text}`);

beforeEach(() => {
  root = repository();
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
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

  it('reads core points against the core contract in this repository', () => {
    mkdirSync(join(root, 'server', 'crates', 'kroma', 'points'), { recursive: true });
    writeFileSync(
      join(root, 'server', 'crates', 'kroma', 'points', 'core.json'),
      JSON.stringify({
        ...contractOf('core'),
        points: { importer: { ...contractOf('core').points.client, answers: 'every' } },
      }),
    );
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

  it('holds a definer to the contract of its latest release tag', () => {
    const dir = moduleIn(root, engines, { [ENGINES]: contractOf(ENGINES) });
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'one');
    git('tag', `${ENGINES}@0.1.0`);
    git('tag', `${ENGINES}@0.0.9`);
    const grown = contractOf(ENGINES, 1, { stats: { answer: 'json', optional: true } });
    writeFileSync(join(dir, 'points', `${ENGINES}.json`), JSON.stringify(grown));

    expect(texts(pointsFindings(openProject(dir)))).toEqual([
      'error tv.acme.engines/client: changed since tv.acme.engines@0.1.0 (client/stats optional method added); bump revision',
    ]);
  });
});

describe('pointProblems', () => {
  it('prints warnings and returns errors named after the module', () => {
    const dir = moduleIn(root, {
      id: 'tv.acme.deluge',
      definesPoints: [{ name: 'x' }],
      consumes: [{ point: `${ENGINES}/client` }],
    });
    writeFileSync(
      join(dir, 'points', 'tv.acme.deluge.json'),
      JSON.stringify(contractOf('tv.acme.deluge')),
    );

    const problems = pointProblems(openProject(dir));

    expect(problems).toEqual([
      'tv.acme.deluge: tv.acme.deluge/client: in the contract but not in definesPoints',
      'tv.acme.deluge: tv.acme.deluge/x: in definesPoints but not in the contract',
    ]);
    expect(vi.mocked(console.log).mock.calls.flat().join('\n')).toContain(
      'no points/tv.acme.engines.json for the points of tv.acme.engines it speaks',
    );
  });
});
