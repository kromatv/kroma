import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { speaks } from './adapters.ts';

let app = '';

beforeEach(() => {
  app = mkdtempSync(join(tmpdir(), 'speaks-'));
});

afterEach(() => {
  rmSync(app, { recursive: true });
});

describe('the engine an app translates through', () => {
  it.each([
    ['paraglide', '{"dependencies":{"@inlang/paraglide-js":"^2"}}'],
    ['paraglide', '{"dependencies":null,"devDependencies":{"@inlang/paraglide-js":"^2"}}'],
    ['paraglide', '{"dependencies":{"@inlang/paraglide-js":"^2","@kromatv/i18n":"1"}}'],
    ['kroma', '{"devDependencies":{"@kromatv/i18n":"workspace:*"}}'],
    ['kroma', '{"dependencies":{"@inlang/paraglide-js":""}}'],
    ['kroma', '{}'],
    ['kroma', 'not a manifest'],
    ['kroma', '[]'],
  ])('is %s for the manifest %s', (engine, manifest) => {
    writeFileSync(join(app, 'package.json'), manifest);

    expect(speaks(app)).toBe(engine);
  });

  it('is the one this repository ships where there is no manifest', () => {
    expect(speaks(app)).toBe('kroma');
  });
});
