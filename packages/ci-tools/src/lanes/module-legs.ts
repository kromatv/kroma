import { matchesAny } from '../glob';
import { isTest } from './lanes';
import { LINKED } from '../sdk/crate-closure';

/** The checks of kromatv/modules, each one a job: its pages, its crates, the
 *  crates run as components, and each module started alone. */
export const LEGS = ['pages', 'crates', 'components', 'audit'] as const;
export type Leg = (typeof LEGS)[number];

/** What a change reaches: its files, the server's crates it can break, and
 *  whether it is in the SDK's lane. */
export interface Change {
  files: readonly string[] | 'all';
  crates: readonly string[];
  sdk: boolean;
}

const KROMA_CLI = ['packages/cli/src/**'];

const HOST_OF: ReadonlyMap<Leg, string> = new Map([
  ['components', 'kroma-wasm-test-runner'],
  ['audit', 'kroma-module-audit'],
]);

const inCli = (files: Change['files']) =>
  files === 'all' || files.some((file) => matchesAny(file, KROMA_CLI) && !isTest(file));

/** The checks of kromatv/modules a change to the SDK runs. The pages follow the
 *  SDK's lane; the others follow the crates a module links, the host that runs
 *  it, and `kroma`, which starts them. */
export function moduleLegs({ files, crates, sdk }: Change): Leg[] {
  const hit = new Set(crates);
  const every = inCli(files) || LINKED.some((crate) => hit.has(`server:${crate}`));
  return LEGS.filter((leg) =>
    leg === 'pages' ? sdk : every || hit.has(`server:${HOST_OF.get(leg)}`),
  );
}
