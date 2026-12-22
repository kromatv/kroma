import { runEach } from './cargo-runs';
import { scope } from './rust-scope';
import { on, type Workspace, withFeatures } from './rust-workspaces';

const DENIED = ['-D', 'clippy::disallowed_methods', '-D', 'clippy::disallowed_types'];

/** Lints every workspace of `list`, then again with the features its bundle ships. */
export async function clippy(list: readonly Workspace[]): Promise<void> {
  await runEach(
    {
      verb: 'clippy',
      args: (ws) => ['clippy', ...scope(ws), '--all-targets', '--', ...DENIED],
    },
    list,
  );
  await runEach(
    {
      verb: 'clippy with features',
      args: (ws) => ['clippy', ...scope(ws), '--all-targets', ...on(ws), '--', ...DENIED],
    },
    withFeatures(list),
  );
}
