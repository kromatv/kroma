// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/sdk';
import { z } from 'zod';

export const Note = z.object({
  text: z.string(),
});
export type Note = z.infer<typeof Note>;

export const Seen = z.object({
  id: z.number().int(),
  note: z.string(),
  seenAt: z.string(),
  title: z.string(),
});
export type Seen = z.infer<typeof Seen>;

export function useList() {
  return useModuleQuery({ path: '/seen', answer: z.array(Seen) });
}

export function useWrite() {
  return useModuleMutation<{ id: number } & Note, void>({
    method: 'PUT',
    path: '/seen/{id}',
    params: ['id'],
    body: 'fields',
    answer: null,
    touches: ['/seen'],
  });
}
