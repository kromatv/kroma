import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cargo, targetDir } from '../cargo';
import { findProjects, type Project, type ServerCrate, workingDir } from '../project';

export interface TestOptions {
  /** Module folders, then the words a test's name must hold to run. */
  args: readonly string[];
  cwd?: string;
}

function testArgs({ dir, features }: ServerCrate, names: readonly string[]): string[] {
  const lib = existsSync(join(dir, 'src/lib.rs')) ? ['--lib'] : ['--bins'];
  const suites = existsSync(join(dir, 'tests')) ? ['--test', '*'] : [];
  const enabled = features.length > 0 ? ['--features', features.join(',')] : [];
  return ['test', ...lib, ...suites, ...enabled, ...(names.length > 0 ? ['--', ...names] : [])];
}

async function passes(project: Project, names: readonly string[], dir: string): Promise<boolean> {
  const { manifest, server } = project;
  if (!server) {
    console.log(`${manifest.id}: no component, so no cargo tests`);
    return true;
  }
  return (await cargo(server.dir, testArgs(server, names), dir)) === 0;
}

/** `kroma test [dirs] [names]`: a module's cargo tests, without the empty runs
 *  cargo prints for its `main.rs` and its docs. A word that is no module's
 *  folder picks the tests whose name holds it. */
export async function testCommand(options: TestOptions): Promise<number> {
  const { args } = options;
  const cwd = workingDir(options);
  const isModule = (arg: string) => existsSync(join(resolve(cwd, arg), 'module.json'));
  const projects = findProjects(args.filter(isModule), cwd);
  const names = args.filter((arg) => !isModule(arg));
  const dir = targetDir(cwd, projects);
  const failed: string[] = [];
  await projects.reduce(
    (before, project) =>
      before.then(async () => {
        if (!(await passes(project, names, dir))) {
          failed.push(project.manifest.id);
        }
      }),
    Promise.resolve(),
  );
  if (failed.length > 0) {
    console.error(`tests failed: ${failed.join(', ')}`);
  }
  return failed.length > 0 ? 1 : 0;
}
