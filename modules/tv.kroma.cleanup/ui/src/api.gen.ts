// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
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

export const BinProblem = z.enum(['notChosen', 'opening', 'inLibrary', 'unreachable']);
export type BinProblem = z.infer<typeof BinProblem>;

export const BinState = z.object({
  days: z.number().int(),
  folder: z.string().nullish(),
  library: z.string().nullish(),
  problem: BinProblem.nullish(),
});
export type BinState = z.infer<typeof BinState>;

export const Keep = z.object({
  episode: z.number().int().nullish(),
  keptAt: z.number().int(),
  key: z.string(),
  kind: z.string(),
  season: z.number().int().nullish(),
  title: z.string(),
});
export type Keep = z.infer<typeof Keep>;

export const KeepBody = z.object({
  id: z.string(),
  kind: z.string(),
  season: z.number().int().nullish(),
});
export type KeepBody = z.infer<typeof KeepBody>;

export const Title = z.object({
  episode: z.number().int().nullish(),
  episodeEnd: z.number().int().nullish(),
  episodeTitle: z.string().nullish(),
  item: z.string(),
  kind: z.string(),
  library: z.string(),
  poster: z.string().nullish(),
  season: z.number().int().nullish(),
  show: z.string().nullish(),
  title: z.string(),
  tmdb: z.number().int().nullish(),
  year: z.number().int().nullish(),
});
export type Title = z.infer<typeof Title>;

export const Proposal = z.object({
  days: z.number().int(),
  frees: z.number().int(),
  lastPlayed: z.number().int(),
  size: z.number().int(),
  title: Title,
});
export type Proposal = z.infer<typeof Proposal>;

export const State = z.enum(['queued', 'removing', 'removed', 'stayed', 'failed', 'returning', 'back']);
export type State = z.infer<typeof State>;

export const Removal = z.object({
  askedAt: z.number().int(),
  confirmedBy: z.string(),
  days: z.number().int(),
  id: z.number().int(),
  leavesAt: z.number().int().nullish(),
  leftIn: z.string().nullish(),
  reason: z.string().nullish(),
  settledAt: z.number().int().nullish(),
  size: z.number().int(),
  state: State,
  title: Title,
});
export type Removal = z.infer<typeof Removal>;

export const RemoveBody = z.object({
  items: z.array(z.string()),
});
export type RemoveBody = z.infer<typeof RemoveBody>;

export const RuleBody = z.object({
  days: z.number().int(),
  paused: z.boolean(),
});
export type RuleBody = z.infer<typeof RuleBody>;

export const RuledLibrary = z.object({
  days: z.number().int().nullish(),
  id: z.string(),
  name: z.string(),
  paused: z.boolean(),
});
export type RuledLibrary = z.infer<typeof RuledLibrary>;

export function useRules() {
  return useModuleQuery({ path: '/rules', answer: z.array(RuledLibrary) });
}

export function useSetRule() {
  return useModuleMutation<{ library: string } & RuleBody, void>({
    method: 'PUT',
    path: '/rules/{library}',
    params: ['library'],
    body: 'fields',
    answer: null,
    touches: ['/rules'],
  });
}

export function useRemoveRule() {
  return useModuleMutation<{ library: string }, void>({
    method: 'DELETE',
    path: '/rules/{library}',
    params: ['library'],
    body: null,
    answer: null,
    touches: ['/rules'],
  });
}

export function useBin() {
  return useModuleQuery({ path: '/bin', answer: BinState });
}

export function useKeeps() {
  return useModuleQuery({ path: '/keeps', answer: z.array(Keep) });
}

export function useKeep() {
  return useModuleMutation<KeepBody, void>({
    method: 'POST',
    path: '/keeps',
    params: [],
    body: 'fields',
    answer: null,
    touches: ['/keeps'],
  });
}

export function useStopKeeping() {
  return useModuleMutation<{ key: string }, void>({
    method: 'DELETE',
    path: '/keeps/{key}',
    params: ['key'],
    body: null,
    answer: null,
    touches: ['/keeps'],
  });
}

export function useKeepFromMenu() {
  return useModuleMutation<ActionCall, ActionResult>({
    method: 'POST',
    path: '/actions/keep',
    params: [],
    body: 'fields',
    answer: ActionResult,
    touches: [],
  });
}

export function useProposals() {
  return useModuleQuery({ path: '/proposals', answer: z.array(Proposal) });
}

export function useRemovals() {
  return useModuleQuery({ path: '/removals', answer: z.array(Removal) });
}

const removeAnswer = z.array(z.number().int());

export function useRemove() {
  return useModuleMutation<RemoveBody, z.infer<typeof removeAnswer>>({
    method: 'POST',
    path: '/removals',
    params: [],
    body: 'fields',
    answer: removeAnswer,
    touches: ['/removals'],
  });
}

export function usePutBack() {
  return useModuleMutation<{ id: number }, void>({
    method: 'POST',
    path: '/removals/{id}/back',
    params: ['id'],
    body: null,
    answer: null,
    touches: ['/removals'],
  });
}
