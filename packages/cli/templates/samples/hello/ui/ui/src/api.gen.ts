// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleQuery } from '__SDK__';
import { z } from 'zod';

export const Hello = z.object({
  answer: z.string(),
});
export type Hello = z.infer<typeof Hello>;

export function useHello() {
  return useModuleQuery({ path: '/hello', answer: Hello });
}
