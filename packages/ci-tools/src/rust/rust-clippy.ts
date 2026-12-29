import { cargoInServer } from './cargo-in-server';
import { scope } from './rust-scope';

const DENIED = ['-D', 'clippy::disallowed_methods', '-D', 'clippy::disallowed_types'];

/** Lints every crate of the server's workspace. */
export const clippy = (): Promise<void> =>
  cargoInServer(['clippy', ...scope(), '--all-targets', '--', ...DENIED]);
