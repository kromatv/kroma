// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/sdk';
import { z } from 'zod';

export const TitleKind = z.enum(['movie', 'show', 'episode']);
export type TitleKind = z.infer<typeof TitleKind>;

export const ActionCall = z.object({
  id: z.string(),
  kind: TitleKind,
  slot: z.string(),
});
export type ActionCall = z.infer<typeof ActionCall>;

export const ActionNotice = z.object({
  key: z.string(),
  params: z.record(z.string(),
  z.unknown()).optional(),
});
export type ActionNotice = z.infer<typeof ActionNotice>;

export const ActionResult = z.union([z.object({ notice: ActionNotice }), z.object({ open: z.string() }), z.object({ refresh: z.boolean() })]);
export type ActionResult = z.infer<typeof ActionResult>;

export const Kept = z.object({
  itemId: z.string(),
  keptBy: z.string(),
  title: z.string(),
});
export type Kept = z.infer<typeof Kept>;

export function useList() {
  return useModuleQuery({ path: '/kept', answer: z.array(Kept) });
}

export function useKeep() {
  return useModuleMutation<ActionCall, ActionResult>({
    method: 'POST',
    path: '/keep',
    params: [],
    body: 'fields',
    answer: ActionResult,
    touches: [],
  });
}

export function useRemove() {
  return useModuleMutation<{ item: string }, void>({
    method: 'DELETE',
    path: '/kept/{item}',
    params: ['item'],
    body: null,
    answer: null,
    touches: ['/kept'],
  });
}

export function usePickNow() {
  return useModuleMutation<void, void>({
    method: 'POST',
    path: '/pick',
    params: [],
    body: null,
    answer: null,
    touches: [],
  });
}
