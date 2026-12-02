import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { panelSlotsOf } from '@kromatv/registry';
import { sdkOf } from './commands/i18n';
import type { Project } from './project';

const HEADER = `// Written by the kroma CLI from this module's module.json, and ignored by git.
// \`kroma dev\` and \`kroma check\` refresh it. Do not edit.
`;

/** The declaration that holds `defineModule`'s `slots` to exactly the panel
 *  slots `panels` names, augmenting the SDK the module imports, `sdk`. */
export function renderSlotTypes(panels: readonly string[], sdk: string): string {
  const members = panels.map((name) => `      '${name}': true;\n`).join('');
  const slots = members === '' ? '    slots: {};\n' : `    slots: {\n${members}    };\n`;
  return `${HEADER}
declare module '${sdk}' {
  interface ModuleRegister {
${slots}  }
}

export {};
`;
}

/** Bring a module's `ui/src/slots.d.ts` in line with its `module.json`:
 *  written while the manifest has `ui`, and removed once it has none. Returns
 *  the path when it moved, else `null`. */
export function writeSlotTypes(project: Project): string | null {
  if (!project.ui) {
    return null;
  }
  const path = join(project.ui.dir, 'src', 'slots.d.ts');
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const ui = project.manifest.ui;
  if (!ui) {
    if (current?.startsWith(HEADER)) {
      rmSync(path);
      return path;
    }
    return null;
  }
  const next = renderSlotTypes(panelSlotsOf(ui), sdkOf(project));
  if (current === next) {
    return null;
  }
  writeFileSync(path, next);
  return path;
}
