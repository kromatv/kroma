import Module, { createRequire } from 'node:module';
import { onTestFinished } from 'vitest';

const require = createRequire(import.meta.url);

/** Answers `require('expo-network')` with `exports` for the rest of the test. */
export function withExpoNetwork(exports: object): void {
  const path = require.resolve('expo-network');
  require.cache[path] = Object.assign(new Module(path), { exports, loaded: true });
  onTestFinished(() => {
    delete require.cache[path];
  });
}
