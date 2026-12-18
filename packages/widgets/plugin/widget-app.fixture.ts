import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE = fileURLToPath(new URL('..', import.meta.url));
const roots: string[] = [];

export function widget(
  kind: string,
  families: string,
  name = `{ en: 'Next up', fr: 'A suivre' }`,
): string {
  const parts = families
    .split(',')
    .map((family) => `${family}: { render: () => Widget.Mark({ size: 20 }) }`);
  return `defineWidget({ kind: '${kind}', gallery: { name: ${name}, description: ${name} }, families: { ${parts.join(', ')} } })`;
}

export function entry(root: string, widgets: string[]): void {
  const source = `import { defineWidget, Widget } from '@kromatv/widgets';\nexport const widgets = [${widgets.join(',\n')}];\n`;
  writeFileSync(join(root, 'widgets.ts'), source);
}

export function app(widgets: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'kroma-widgets-'));
  roots.push(root);
  writeFileSync(join(root, 'package.json'), '{ "name": "app", "private": true }');
  mkdirSync(join(root, 'node_modules', '@kromatv'), { recursive: true });
  symlinkSync(PACKAGE, join(root, 'node_modules', '@kromatv', 'widgets'));
  entry(root, widgets);
  return root;
}

export function removeApps(): void {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
}
