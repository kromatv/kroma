import { COMPILED, reactCompiler } from '@kromatv/bundler/react-compiler';
import type { Plugin } from 'vite';

const AS_WRITTEN = [COMPILED.exclude, /\.(?:test|fixture|widget)\.tsx?$/, /\/modules\/tv\./];
const CACHE_CHECK = /^([ \t]*)if \((\$\d*\[)/gm;

/** The compiler for the unit tests, which run a component as the apps ship it.
 *  A test's own components, a module's pages and a phone widget's layout stay
 *  as written, because nothing compiles them for the apps either. The caches
 *  the compiler adds are no branch of the source, so the coverage report leaves
 *  them out. */
export function compiledForTests(): Plugin[] {
  return [
    reactCompiler(AS_WRITTEN),
    {
      name: 'kroma:uncounted-caches',
      enforce: 'post',
      transform: (code) =>
        code.includes('react/compiler-runtime')
          ? {
              code: code.replaceAll(
                CACHE_CHECK,
                '$1/* istanbul ignore else */ if (/* istanbul ignore next */ $2',
              ),
              map: null,
            }
          : null,
    },
  ];
}
