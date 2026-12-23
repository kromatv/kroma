// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '__SDK__';
import { z } from 'zod';

export const NewNote = z.object({
  body: z.string(),
});
export type NewNote = z.infer<typeof NewNote>;

export const Note = z.object({
  author: z.string(),
  body: z.string(),
  id: z.number().int(),
});
export type Note = z.infer<typeof Note>;

export function useList() {
  return useModuleQuery({ path: '/notes', answer: z.array(Note) });
}

export function useAdd() {
  return useModuleMutation<NewNote, Note>({
    method: 'POST',
    path: '/notes',
    params: [],
    body: 'fields',
    answer: Note,
    touches: ['/notes'],
  });
}

export function useRemove() {
  return useModuleMutation<{ id: number }, void>({
    method: 'DELETE',
    path: '/notes/{id}',
    params: ['id'],
    body: null,
    answer: null,
    touches: ['/notes'],
  });
}
