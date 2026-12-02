import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isModuleSlot, panelSlotsOf, type PointsFile, slotPropsType } from '@kromatv/registry';
import { sdkOf } from './commands/i18n';
import { contractsOf, filesOf } from './point-files';
import type { Project } from './project';

const WRITTEN_BY = '// Written by the kroma CLI';

const HEADER = `${WRITTEN_BY} from this module's module.json and points/, and ignored by git.
// \`kroma dev\` and \`kroma check\` refresh it. Do not edit.
`;

interface SlotDeclarations {
  panels: readonly string[] | null;
  props: Readonly<Record<string, string>>;
}

function propsBlock(props: SlotDeclarations['props']): string {
  const members = Object.entries(props).map(([name, type]) => `    '${name}': ${type};\n`);
  return members.length === 0 ? '' : `  interface SlotProps {\n${members.join('')}  }\n`;
}

function registerBlock(panels: SlotDeclarations['panels']): string {
  if (panels === null) {
    return '';
  }
  const members = panels.map((name) => `      '${name}': true;\n`).join('');
  const slots = members === '' ? '    slots: {};\n' : `    slots: {\n${members}    };\n`;
  return `  interface ModuleRegister {\n${slots}  }\n`;
}

/** The declaration that types the slots a module has to do with, augmenting
 *  the SDK the module imports, `sdk`: `SlotProps` gains `props`, the
 *  TypeScript of each module slot it fills or opens by name, and
 *  `defineModule`'s `slots` is held to exactly `panels`, the panel slots `ui`
 *  lists, unless `panels` is `null` for a module with no `ui`. */
export function renderSlotTypes(declared: SlotDeclarations, sdk: string): string {
  return `${HEADER}
declare module '${sdk}' {
${propsBlock(declared.props)}${registerBlock(declared.panels)}}

export {};
`;
}

function openedSlots(project: Project, pins: ReadonlyMap<string, PointsFile>): string[] {
  const { id, ui } = project.manifest;
  const filled = Object.keys(ui ?? {}).filter(isModuleSlot);
  const opened = Object.keys(pins.get(id)?.slots ?? {}).map((local) => `${id}/${local}`);
  return [...new Set([...filled, ...opened])];
}

function declarationsOf(project: Project): SlotDeclarations | null {
  const pins = filesOf(contractsOf(project.dir));
  const props: Record<string, string> = {};
  for (const name of openedSlots(project, pins)) {
    const type = slotPropsType(pins, name);
    if (type !== null) {
      props[name] = type;
    }
  }
  const { ui } = project.manifest;
  if (!ui && Object.keys(props).length === 0) {
    return null;
  }
  return { panels: ui ? panelSlotsOf(ui) : null, props };
}

/** Bring a module's `ui/src/slots.d.ts` in line with its `module.json` and
 *  its contracts: written while the manifest has `ui` or a slot a module opens
 *  has props to type, and removed once neither holds. Returns the path when it
 *  moved, else `null`. */
export function writeSlotTypes(project: Project): string | null {
  if (!project.ui) {
    return null;
  }
  const path = join(project.ui.dir, 'src', 'slots.d.ts');
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const declared = declarationsOf(project);
  if (!declared) {
    if (!current?.startsWith(WRITTEN_BY)) {
      return null;
    }
    rmSync(path);
    return path;
  }
  const next = renderSlotTypes(declared, sdkOf(project));
  if (current === next) {
    return null;
  }
  writeFileSync(path, next);
  return path;
}
