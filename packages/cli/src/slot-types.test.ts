import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openProject } from './project';
import { renderSlotTypes, writeSlotTypes } from './slot-types';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const MANIFEST = { schemaVersion: 3, id: 'tv.kroma.notes', name: 'Notes', version: '0.1.0' };

function serverOnlyAt(manifest: object): string {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-cli-slots-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'module.json'), JSON.stringify({ ...MANIFEST, ...manifest }));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'notes' }));
  return dir;
}

function moduleAt(manifest: object): string {
  const dir = serverOnlyAt(manifest);
  mkdirSync(join(dir, 'ui/src'), { recursive: true });
  writeFileSync(join(dir, 'ui/src/module.tsx'), 'export default {};');
  return dir;
}

const declared = (dir: string) => join(dir, 'ui/src/slots.d.ts');

describe('renderSlotTypes', () => {
  it('declares each panel slot on the SDK the module imports', () => {
    const text = renderSlotTypes(['requests.detail', 'library.upgrades'], '@kromatv/sdk');

    expect(text).toContain("declare module '@kromatv/sdk' {");
    expect(text).toContain("      'requests.detail': true;\n      'library.upgrades': true;\n");
    expect(text.endsWith('export {};\n')).toBe(true);
  });

  it('declares no slot at all for a ui that holds no panel', () => {
    expect(renderSlotTypes([], '@kromatv/sdk')).toContain('    slots: {};\n');
  });
});

describe('writeSlotTypes', () => {
  it('writes the declaration beside the page from the panel slots ui lists', () => {
    const dir = moduleAt({ ui: { 'requests.detail': [{ id: 'search' }] } });

    const written = writeSlotTypes(openProject(dir));

    expect(written).toBe(declared(dir));
    expect(readFileSync(declared(dir), 'utf8')).toContain("'requests.detail': true;");
  });

  it('leaves a declaration that is current as it is', () => {
    const project = openProject(moduleAt({ ui: { 'requests.detail': [{ id: 'search' }] } }));
    writeSlotTypes(project);

    expect(writeSlotTypes(project)).toBeNull();
  });

  it('removes its declaration once the manifest drops ui, and leaves a file it did not write', () => {
    const dir = moduleAt({});
    writeFileSync(declared(dir), renderSlotTypes(['requests.detail'], '@kromatv/sdk'));
    const own = moduleAt({});
    writeFileSync(declared(own), 'export {};\n');

    expect(writeSlotTypes(openProject(dir))).toBe(declared(dir));
    expect(existsSync(declared(dir))).toBe(false);
    expect(writeSlotTypes(openProject(own))).toBeNull();
    expect(existsSync(declared(own))).toBe(true);
  });

  it('writes nothing for a module with no page', () => {
    const dir = serverOnlyAt({ ui: { 'requests.detail': [{ id: 'search' }] } });

    expect(writeSlotTypes(openProject(dir))).toBeNull();
  });
});
