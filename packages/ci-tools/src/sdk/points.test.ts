import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { stagePoints } from './points';

it('stages the contract of the core', () => {
  const repo = mkdtempSync(join(tmpdir(), 'kroma-stage-points-'));
  mkdirSync(join(repo, 'server/crates/kroma/points'), { recursive: true });
  writeFileSync(join(repo, 'server/crates/kroma/points/core.json'), '{"points":{}}');

  stagePoints(repo, join(repo, 'out'));

  expect(readFileSync(join(repo, 'out/points/core.json'), 'utf8')).toBe('{"points":{}}');
});
