import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cargo, targetDir } from '../cargo';
import { pageTestsPass } from '../page-tests';
import { findProjects, type Project, type ServerCrate, workingDir } from '../project';

export interface TestOptions {
  /** Module folders, then the words a test's name must hold to run. */
  args: readonly string[];
  /** Run the cargo tests; off leaves the page's alone. */
  rust?: boolean;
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

async function failedCargo(
  projects: readonly Project[],
  names: readonly string[],
  dir: string,
): Promise<string[]> {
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
  return failed;
}

/** `kroma test [dirs] [names]`: a module's cargo tests, without the empty runs
 *  cargo prints for its `main.rs` and its docs, then its page's. A word that is
 *  no module's folder picks the tests whose name holds it. */
export async function testCommand(options: TestOptions): Promise<number> {
  const { args, rust = true } = options;
  const cwd = workingDir(options);
  const isModule = (arg: string) => existsSync(join(resolve(cwd, arg), 'module.json'));
  const projects = findProjects(args.filter(isModule), cwd);
  const names = args.filter((arg) => !isModule(arg));
  const failed = rust ? await failedCargo(projects, names, targetDir(cwd, projects)) : [];
  if (!(await pageTestsPass(projects, { names, cwd }))) {
    failed.push('the page tests');
  }
  if (failed.length > 0) {
    console.error(`tests failed: ${failed.join(', ')}`);
  }
  return failed.length > 0 ? 1 : 0;
}
