import {
  type KromaModule,
  type ModuleComponentProps,
  NATIVE_ENTRY,
  SHARED_GLOBAL,
} from '@kromatv/module-sdk';
import type { ComponentType } from 'react';
import { z } from 'zod';

const MAX_SOURCE_LENGTH = 8 * 1024 * 1024;

function isObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null;
}

function isFunction(value: unknown): boolean {
  return typeof value === 'function';
}

const Component = z.custom<ComponentType<ModuleComponentProps>>(
  (value) => isFunction(value) || isObject(value),
);
const Words = z.record(z.string(), z.string());

const NativeModule = z.object({
  id: z.string().nonempty(),
  version: z.string(),
  dependencies: Words.optional(),
  optionalDependencies: Words.optional(),
  routes: z.array(z.object({ path: z.string(), component: Component })).optional(),
  navItems: z
    .array(
      z.object({
        to: z.string(),
        label: z.string(),
        icon: z.string().optional(),
        section: z.string().optional(),
        requires: z.string().optional(),
      }),
    )
    .optional(),
  settingsPanels: z
    .array(z.object({ id: z.string(), label: z.string(), component: Component }))
    .optional(),
  slots: z.custom<NonNullable<KromaModule['slots']>>(isObject).optional(),
  locales: z.record(z.string(), Words).optional(),
  exports: z.custom<NonNullable<KromaModule['exports']>>(isFunction).optional(),
  setup: z.custom<NonNullable<KromaModule['setup']>>(isFunction).optional(),
});

const NativeExports = z.object({ default: NativeModule });

/** Runs one module's `native.js` against `shared` and returns the module it
 *  exports: the script fills `module.exports` as the body of a function, the
 *  shared modules read off the global it expects them on. Throws when the
 *  script is too long, throws itself, or exports no module. */
export function evaluateNative(
  source: string,
  shared: Readonly<Record<string, unknown>>,
): KromaModule {
  if (source.length > MAX_SOURCE_LENGTH) {
    throw new Error(`${NATIVE_ENTRY} is longer than ${MAX_SOURCE_LENGTH} characters`);
  }
  Reflect.set(globalThis, SHARED_GLOBAL, shared);
  const holder = { exports: {} };
  // oxlint-disable-next-line no-new-func, typescript/no-implied-eval -- the module contract: native.js runs as the body of a function
  const run = new Function('module', 'exports', source);
  Reflect.apply(run, undefined, [holder, holder.exports]);
  const exported = NativeExports.safeParse(holder.exports);
  if (!exported.success) {
    throw new Error(`${NATIVE_ENTRY} exports no module: ${z.prettifyError(exported.error)}`);
  }
  return exported.data.default;
}
