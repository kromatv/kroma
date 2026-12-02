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

const SETTINGS = 'tv.acme.torrents/client.settings';

function contractAt(dir: string, definer: string, slots: object): void {
  mkdirSync(join(dir, 'points'), { recursive: true });
  const types = { ClientSettings: { fields: { clientId: 'string', readOnly: 'bool' } } };
  const file = { definer, points: {}, slots, types };
  writeFileSync(join(dir, 'points', `${definer}.json`), JSON.stringify(file));
}

const settingsSlot = { kind: 'panel', version: 1, revision: 1, props: 'ClientSettings' };

describe('renderSlotTypes', () => {
  it('declares each panel slot on the SDK the module imports', () => {
    const text = renderSlotTypes(
      { panels: ['requests.detail', 'library.upgrades'], props: {} },
      '@kromatv/sdk',
    );

    expect(text).toContain("declare module '@kromatv/sdk' {");
    expect(text).toContain("      'requests.detail': true;\n      'library.upgrades': true;\n");
    expect(text).not.toContain('SlotProps');
    expect(text.endsWith('export {};\n')).toBe(true);
  });

  it('declares no slot at all for a ui that holds no panel', () => {
    expect(renderSlotTypes({ panels: [], props: {} }, '@kromatv/sdk')).toContain(
      '    slots: {};\n',
    );
  });

  it('adds the props of each slot a module opens, and leaves defineModule alone without ui', () => {
    const text = renderSlotTypes(
      { panels: null, props: { [SETTINGS]: '{ clientId: string }' } },
      '@kromatv/sdk',
    );

    expect(text).toContain(
      `  interface SlotProps {\n    '${SETTINGS}': { clientId: string };\n  }\n`,
    );
    expect(text).not.toContain('ModuleRegister');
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
    writeFileSync(
      declared(dir),
      renderSlotTypes({ panels: ['requests.detail'], props: {} }, '@kromatv/sdk'),
    );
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

  it('types the props of a slot another module opens from the pinned contract', () => {
    const dir = moduleAt({ ui: { [SETTINGS]: [{ id: 'advanced' }] } });
    contractAt(dir, 'tv.acme.torrents', { 'client.settings': settingsSlot });

    writeSlotTypes(openProject(dir));

    const text = readFileSync(declared(dir), 'utf8');
    expect(text).toContain(`'${SETTINGS}': { clientId: string; readOnly: boolean };`);
    expect(text).toContain(`'${SETTINGS}': true;`);
  });

  it('types the slots a module opens itself, though its ui fills none', () => {
    const dir = moduleAt({});
    contractAt(dir, 'tv.kroma.notes', { 'note.extra': settingsSlot });

    writeSlotTypes(openProject(dir));

    const text = readFileSync(declared(dir), 'utf8');
    expect(text).toContain("'tv.kroma.notes/note.extra': { clientId: string; readOnly: boolean };");
    expect(text).not.toContain('ModuleRegister');
  });

  it('leaves out the props of a slot no pinned contract opens', () => {
    const dir = moduleAt({ ui: { [SETTINGS]: [{ id: 'advanced' }] } });
    contractAt(dir, 'tv.acme.torrents', {});

    writeSlotTypes(openProject(dir));

    expect(readFileSync(declared(dir), 'utf8')).not.toContain('SlotProps');
  });
});
