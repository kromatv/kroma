import { relative, resolve } from 'node:path';
import { workingDir } from '../project';
import { emptyFolder, installed, startHistory } from '../scaffold/folder';
import { writeRepository } from '../scaffold/repository';

export interface InitOptions {
  /** The folder to start it in: the current one when left out. */
  dir?: string;
  install?: boolean;
  cwd?: string;
}

function nextSteps(where: string): string {
  const step = where ? [`cd ${where}`] : [];
  return [...step, 'bun run kroma create    # add a module, as many times as you want'].join('\n');
}

/** `kroma init [dir]`: a repository that holds several modules. They share one
 *  version of the SDK, one toolchain and one registry, and `kroma create` adds
 *  one to it. */
export async function initCommand(options: InitOptions): Promise<number> {
  const cwd = workingDir(options);
  const target = emptyFolder(resolve(cwd, options.dir ?? '.'));
  const files = writeRepository(target);
  await startHistory(target);

  const where = relative(cwd, target);
  console.log(`started a repository of modules in ${where || '.'} (${files.length} files)`);
  if (options.install !== false && !(await installed(target))) {
    return 1;
  }
  console.log(nextSteps(where));
  return 0;
}
