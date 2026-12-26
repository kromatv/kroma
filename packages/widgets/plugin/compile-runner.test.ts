import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TemplateBundle } from '../src/template/schema.ts';

const argv = [...process.argv];
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-widgets-runner-'));
});

afterEach(() => {
  process.argv = [...argv];
  vi.resetModules();
});

function runWith(...args: string[]) {
  process.argv = ['bun', 'compile-runner.ts', ...args];
  return import('./compile-runner.ts');
}

describe('the runner that compiles an app’s widgets', () => {
  it('writes the bundle of the widgets the entry exports', async () => {
    const entry = join(dir, 'widgets.mjs');
    const out = join(dir, 'out.json');
    const gallery = { name: { en: 'Next' }, description: { en: 'What is next' } };
    const widgets = [{ kind: 'next', gallery, families: {} }];
    writeFileSync(entry, `export const widgets = ${JSON.stringify(widgets)};\n`);

    await runWith(entry, out);

    expect(TemplateBundle.parse(JSON.parse(readFileSync(out, 'utf8'))).widgets).toEqual(widgets);
  });

  it.each([[[]], [['widgets.ts']]])('says how it is called when given %j', async (args) => {
    await expect(runWith(...args)).rejects.toThrow('usage: bun compile-runner.ts');
  });

  it('refuses an entry that exports no widgets', async () => {
    const entry = join(dir, 'nothing.mjs');
    writeFileSync(entry, 'export const other = 1;\n');

    await expect(runWith(entry, join(dir, 'out.json'))).rejects.toThrow('widgets');
  });
});
