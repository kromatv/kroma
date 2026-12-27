import { dirname, join } from 'node:path';
import { COMPONENT_TARGET, cargo } from './cargo';
import { HOST_PROFILE, hostCrate, hostOutput, hostTarget } from './host-crate';

const RUNNER = 'kroma-wasm-test-runner';

/** Builds the runner that starts a test binary the way the server starts a
 *  module, and returns the arguments that have `cargo test` use it. `target` is
 *  where the modules' own output goes. */
export async function componentTestArgs(cwd: string, target: string): Promise<string[]> {
  const dir = hostTarget(target);
  if ((await cargo(dirname(hostCrate(RUNNER, cwd)), ['build', ...HOST_PROFILE], dir)) !== 0) {
    throw new Error('the runner of the component tests did not build');
  }
  const runner = JSON.stringify([join(hostOutput(dir), RUNNER)]);
  return ['--target', COMPONENT_TARGET, '--config', `target.${COMPONENT_TARGET}.runner=${runner}`];
}
