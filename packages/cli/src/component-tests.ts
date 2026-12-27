import { dirname, join } from 'node:path';
import { COMPONENT_TARGET, cargo } from './cargo';
import { hostCrate } from './host-crate';

const RUNNER = 'kroma-wasm-test-runner';
const PROFILE = 'wasm-test-runner';

const OPTIMISED = [
  `profile.${PROFILE}.inherits="release"`,
  `profile.${PROFILE}.lto=false`,
  `profile.${PROFILE}.codegen-units=16`,
];

const BUILD = ['build', '--profile', PROFILE, ...OPTIMISED.flatMap((set) => ['--config', set])];

/** Builds the runner that starts a test binary the way the server starts a
 *  module, and returns the arguments that have `cargo test` use it. `target` is
 *  where the modules' own output goes. */
export async function componentTestArgs(cwd: string, target: string): Promise<string[]> {
  const dir = join(target, 'test-runner');
  if ((await cargo(dirname(hostCrate(RUNNER, cwd)), BUILD, dir)) !== 0) {
    throw new Error('the runner of the component tests did not build');
  }
  const runner = JSON.stringify([join(dir, PROFILE, RUNNER)]);
  return ['--target', COMPONENT_TARGET, '--config', `target.${COMPONENT_TARGET}.runner=${runner}`];
}
