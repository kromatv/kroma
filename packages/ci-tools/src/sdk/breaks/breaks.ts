import { join } from 'node:path';
import { $ } from 'bun';
import { entriesOf } from './entries';
import { exportedNames } from './exported-names';
import { type Question, type Sdks, writeProbe } from './probe';
import { type Break, breaksIn } from './refusals';

/** The entries whose components and hooks are asked what they still accept. */
const CALLED: ReadonlySet<string> = new Set(['@kromatv/module-sdk', '@kromatv/ui/kit']);

/** What the module SDK exports for the host that draws a page, not for the page. */
const FOR_THE_HOST: ReadonlySet<string> = new Set([
  'AdminHostProvider',
  'ModuleHostStateProvider',
  'ModuleSlotProvider',
  'moduleContributions',
  'settleModules',
]);

const asks =
  (entry: string, kind: Question['kind']) =>
  (name: string): Question => ({
    id: `${entry} ${name}`,
    entry,
    name,
    kind,
  });

function questionsOf([entry, file]: [string, string]): Question[] {
  const names = [...exportedNames(file)];
  const called = names
    .filter(([name, { type }]) => CALLED.has(entry) && !type && !FOR_THE_HOST.has(name))
    .map(([name]) => name);
  return [
    ...names.map(([name]) => name).map(asks(entry, 'gone')),
    ...called.map(asks(entry, 'Props')),
    ...called.map(asks(entry, 'Takes')),
  ];
}

/** What a page written for the SDK unpacked in `released` would lose with the
 *  one in `now`: the names that are gone, and the parts of the kit and of the
 *  module SDK that refuse what they took. `project` is a module with its
 *  packages installed. */
export async function breaksBetween(sdks: Sdks, project: string): Promise<Break[]> {
  const dir = join(project, 'breaks');
  const questions = [...entriesOf(sdks.released)].flatMap(questionsOf);
  writeProbe(sdks, { dir, questions });
  const compiled = await $`bun x tsc --project ${dir} --pretty false`
    .cwd(project)
    .nothrow()
    .quiet();
  return breaksIn(compiled.stdout.toString(), questions);
}
