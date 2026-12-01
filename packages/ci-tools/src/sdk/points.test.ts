import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { stagePoints } from './points';

let dir = '';

function write(path: string): void {
  mkdirSync(join(dir, path, '..'), { recursive: true });
  writeFileSync(join(dir, path), '{}');
}

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('stagePoints', () => {
  it('stages each definer’s own contract and the core’s, and no pin', () => {
    dir = mkdtempSync(join(tmpdir(), 'kroma-stage-points-'));
    write('modules/tv.kroma.torrents/points/tv.kroma.torrents.json');
    write('modules/tv.kroma.acquisition/points/tv.kroma.torrents.json');
    write('modules/tv.kroma.mdns/module.json');
    write('server/crates/kroma/points/core.json');

    const staged = stagePoints(dir, join(dir, 'out'));

    expect(staged).toEqual(['core.json', 'tv.kroma.torrents.json']);
    expect(readdirSync(join(dir, 'out', 'points')).sort()).toEqual(staged);
  });
});
