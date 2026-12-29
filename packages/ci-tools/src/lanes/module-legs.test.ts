import { describe, expect, it } from 'vitest';
import { type Change, LEGS, moduleLegs } from './module-legs';

const change = (part: Partial<Change>): Change => ({
  files: [],
  crates: [],
  sdk: false,
  ...part,
});

describe('moduleLegs', () => {
  it('runs nothing for a change no module can feel', () => {
    expect(moduleLegs(change({ crates: ['server', 'server:kroma-engine'] }))).toEqual([]);
  });

  it('checks the pages for a change to the packages the SDK carries', () => {
    expect(moduleLegs(change({ files: ['packages/ui/src/index.ts'], sdk: true }))).toEqual([
      'pages',
    ]);
  });

  it('runs everything but the pages for a crate modules link', () => {
    expect(moduleLegs(change({ crates: ['server:kroma-sqlite-guest'] }))).toEqual([
      'crates',
      'components',
      'audit',
    ]);
  });

  it('runs what a host starts when only the host changed', () => {
    expect(moduleLegs(change({ crates: ['server:kroma-wasm-test-runner'] }))).toEqual([
      'components',
    ]);
    expect(moduleLegs(change({ crates: ['server:kroma-module-audit'] }))).toEqual(['audit']);
  });

  it('runs every check for the command that starts them, and none for its tests', () => {
    const command = 'packages/cli/src/commands/audit';

    expect(moduleLegs(change({ files: [`${command}.ts`], sdk: true }))).toEqual([...LEGS]);
    expect(moduleLegs(change({ files: [`${command}.test.ts`] }))).toEqual([]);
  });

  it('runs every check when the changed files cannot be listed', () => {
    expect(moduleLegs(change({ files: 'all', sdk: true }))).toEqual([...LEGS]);
  });
});
