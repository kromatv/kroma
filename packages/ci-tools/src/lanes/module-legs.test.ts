import { describe, expect, it } from 'vitest';
import { type Change, moduleLegs } from './module-legs';

const change = (part: Partial<Change>): Change => ({
  files: [],
  crates: [],
  ...part,
});

describe('moduleLegs', () => {
  it('runs nothing for a change no module can feel', () => {
    expect(moduleLegs(change({ crates: ['server', 'server:kroma-engine'] }))).toEqual([]);
  });

  it('leaves a change to the packages the SDK carries to the job of the SDK', () => {
    expect(moduleLegs(change({ files: ['packages/ui/src/index.ts'] }))).toEqual([]);
  });

  it('runs both checks for a crate modules link', () => {
    expect(moduleLegs(change({ crates: ['server:kroma-sqlite-guest'] }))).toEqual([
      'crates',
      'components',
    ]);
  });

  it('runs what a host starts when only the host changed', () => {
    expect(moduleLegs(change({ crates: ['server:kroma-wasm-test-runner'] }))).toEqual([
      'components',
    ]);
    expect(moduleLegs(change({ crates: ['server:kroma-module-audit'] }))).toEqual(['components']);
  });

  it('runs both checks for the command that starts them, and none for its tests', () => {
    const command = 'packages/cli/src/commands/audit';

    expect(moduleLegs(change({ files: [`${command}.ts`] }))).toEqual(['crates', 'components']);
    expect(moduleLegs(change({ files: [`${command}.test.ts`] }))).toEqual([]);
  });

  it('runs both checks when the changed files cannot be listed', () => {
    expect(moduleLegs(change({ files: 'all' }))).toEqual(['crates', 'components']);
  });
});
