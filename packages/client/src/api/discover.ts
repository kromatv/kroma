import { type DomainFactory, domainKey, lazily } from '../core/client';

// The Metro half; `discover.web.ts` is Vite's. Metro expands `require.context` at build time from
// the literal call below.
interface MetroContext {
  keys(): string[];
  (key: string): { default: DomainFactory };
}

interface MetroIndexContext {
  keys(): string[];
  (key: string): unknown;
}

declare const require: {
  context(directory: string, recursive: boolean, filter: RegExp): MetroContext & MetroIndexContext;
};

function every(): Record<string, DomainFactory> {
  const context = require.context('.', true, /\/client\.ts$/);
  const reads = context.keys().map((key) => [domainKey(key), () => context(key).default] as const);
  return lazily(Object.fromEntries(reads));
}

export const domains: Readonly<Record<string, DomainFactory>> = every();

function everyIndex(): Record<string, unknown> {
  const context = require.context('.', true, /\/index\.ts$/);
  const reads = context.keys().map((key) => [domainKey(key), () => context(key)] as const);
  return lazily<unknown>(Object.fromEntries(reads));
}

/** Every domain's public module (`@kromatv/client/<domain>`) by domain name, for
 *  a host that hands them to code it loads at runtime. */
export const domainModules: Readonly<Record<string, unknown>> = everyIndex();
