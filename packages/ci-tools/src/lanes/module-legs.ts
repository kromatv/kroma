import { matchesAny } from '../glob';
import { isTest } from './lanes';
import { LINKED } from '../sdk/crate-closure';

/** The checks of kromatv/modules: its pages, its crates, and the crates run as
 *  components, where each module is also started alone. */
export const LEGS = ['pages', 'crates', 'components'] as const;
export type Leg = (typeof LEGS)[number];

/** What a change reaches: its files and the server's crates it can break. */
export interface Change {
  files: readonly string[] | 'all';
  crates: readonly string[];
}

const KROMA_CLI = ['packages/cli/src/**'];

const HOSTS = ['server:kroma-wasm-test-runner', 'server:kroma-module-audit'];

const inCli = (files: Change['files']) =>
  files === 'all' || files.some((file) => matchesAny(file, KROMA_CLI) && !isTest(file));

/** The checks of kromatv/modules that take a job of their own, for a change to a
 *  crate a module links, to the host that runs it, or to `kroma`, which starts
 *  them. The pages are a step of the SDK's job. */
export function moduleLegs({ files, crates }: Change): Leg[] {
  const hit = new Set(crates);
  if (inCli(files) || LINKED.some((crate) => hit.has(`server:${crate}`))) {
    return ['crates', 'components'];
  }
  return HOSTS.some((host) => hit.has(host)) ? ['components'] : [];
}
