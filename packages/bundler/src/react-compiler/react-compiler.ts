import { oncePerSource } from '@kromatv/ui/vite/once-per-source';
import type { Plugin } from 'vite';
import { compileReactSourceOffThread } from './react-compiler-transform.cjs';

/** The modules the compiler is handed: the workspace's scripts. */
export const COMPILED = { include: /\.[cm]?[jt]sx?(?:$|\?)/, exclude: /node_modules/ };

const RUNTIME = 'react/compiler-runtime';

/** Compile original JSX with Oxc before the host's JSX and Refresh transforms.
 *  A module that holds nothing to compile stays as written. `exclude` replaces
 *  what is never read, dependencies by default. */
export function reactCompiler(exclude: RegExp | RegExp[] = COMPILED.exclude): Plugin {
  const compile = oncePerSource((source, id) => compileReactSourceOffThread(source, id));
  return {
    name: 'kroma:oxc-react-compiler',
    enforce: 'pre',
    transform: {
      order: 'pre',
      filter: { id: { include: COMPILED.include, exclude } },
      async handler(source, id) {
        const result = await compile(source, id);
        return result?.code.includes(RUNTIME) ? { code: result.code, map: result.map } : null;
      },
    },
  };
}
