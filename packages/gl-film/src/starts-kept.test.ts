import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const common = path.join(import.meta.dirname, '../common');
const folder = mkdtempSync(path.join(tmpdir(), 'kroma-starts-'));
const keeper = path.join(folder, 'starts');

execFileSync('/usr/bin/c++', [
  '-std=c++20',
  '-Wall',
  '-Wextra',
  '-pthread',
  '-o',
  keeper,
  path.join(common, 'Starts.cpp'),
  path.join(common, 'test/StartsTest.cpp'),
]);

const run = (...args: string[]) =>
  execFileSync(keeper, args, { encoding: 'utf8' }).trim().split('\n');

describe('the lost starts on the disk of a device', () => {
  it('are none before a film was ever there, and last from one start of the app to the next', () => {
    const file = path.join(folder, 'kept');

    expect(run(file, '1')).toEqual(['0', '1']);
    expect(run(file, '2')).toEqual(['1', '2']);
    expect(run(file)).toEqual(['2']);
  });

  it('leave no file behind once the app went on after they were forgotten', () => {
    const file = path.join(folder, 'forgotten');

    expect(run(file, '1', '0', '+')).toEqual(['0', '1', '1', '0']);
    expect(existsSync(file)).toBe(false);
  });

  it('are still there when the app ends right after they were forgotten', () => {
    const file = path.join(folder, 'ended');

    run(file, '1', '0');

    expect(run(file)).toEqual(['1']);
  });

  it('are not forgotten once a new one was counted', () => {
    const file = path.join(folder, 'counted');

    expect(run(file, '1', '0', '2', '+')).toEqual(['0', '1', '1', '2', '2']);
  });

  it('are none on a device that cannot write them', () => {
    expect(run(path.join(folder, 'nowhere/kept'), '1')).toEqual(['0', '0']);
  });

  it('are counted anew when a package is put in the place of another', () => {
    const app = path.join(folder, 'app');
    mkdirSync(app);

    utimesSync(app, 1000, 1000);
    const first = run('--file', `${folder}/`, app);
    const again = run('--file', `${folder}/`, app);
    utimesSync(app, 2000, 2000);
    const updated = run('--file', `${folder}/`, app);

    expect(again).toEqual(first);
    expect(updated).not.toEqual(first);
    expect(first[0]).toContain(`${folder}/gl-film-`);
  });
});
