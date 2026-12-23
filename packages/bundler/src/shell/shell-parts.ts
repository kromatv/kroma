import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

// Which tier is being built, as a member expression rather than a bare global:
// the browser client never defines it, and a bare identifier would throw there.
//
// What reads it is the kit's frost. A `backdrop-filter` re-blurs whenever
// anything BEHIND it changes, and a television composites that on the CPU: a
// 2024 Samsung panel drew the sign-in at 40fps, and 60 with the blur gone.
export const TV_TIER = { 'globalThis.__KROMA_TV_TIER__': 'true' } as const;

/** What a build strips from its one bundle, on every tier. */
export const MINIFY = {
  compress: { dropConsole: true, dropDebugger: true },
  mangle: true,
  codegen: true,
} as const;

const TV_SOURCES = '../../packages/tv/src';

export function tvAlias(shellUrl: string): Record<string, string> {
  return { '#tv': fileURLToPath(new URL(TV_SOURCES, shellUrl)) };
}

/** The alias of a packaged build, whose `?workbench` a television has no way to
 *  ask for: a lazy chunk nothing can ever fetch, 169 kB. The stub comes first,
 *  since Vite matches string aliases by prefix in order. */
export function packagedTvAlias(shellUrl: string): Record<string, string> {
  const stub = fileURLToPath(new URL('workbench-stub.component.tsx', import.meta.url));
  return { '#tv/workbench.component': stub, ...tvAlias(shellUrl) };
}

/** This machine's address on the network, for a television to reach its dev
 *  server at. `KROMA_TV_HOST` wins. */
export function lanIp(): string | undefined {
  if (process.env.KROMA_TV_HOST) {
    return process.env.KROMA_TV_HOST;
  }
  return Object.values(networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .find((address) => address.family === 'IPv4' && !address.internal)?.address;
}
