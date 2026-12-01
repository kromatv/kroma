// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const Acknowledged = z.object({
  ok: z.boolean(),
});
export type Acknowledged = z.infer<typeof Acknowledged>;

export const AnalyzeBody = z.object({
  magnetOrUrl: z.string(),
});
export type AnalyzeBody = z.infer<typeof AnalyzeBody>;

export const Blocked = z.object({
  addedAt: z.number().int(),
  id: z.string(),
  indexerId: z.string().nullish(),
  infoHash: z.string().nullish(),
  kind: z.enum(['movie',
  'show']),
  reason: z.string(),
  releaseTitle: z.string(),
  tmdbId: z.number().int(),
});
export type Blocked = z.infer<typeof Blocked>;

export const CutoffEntry = z.object({
  below: z.number().int(),
  bestQuality: z.string().nullish(),
  kind: z.enum(['movie',
  'show']),
  posterUrl: z.string().nullish(),
  profileName: z.string(),
  title: z.string(),
  tmdbId: z.number().int(),
  units: z.number().int(),
  year: z.number().int().nullish(),
});
export type CutoffEntry = z.infer<typeof CutoffEntry>;

export const DefaultBody = z.object({
  id: z.string(),
});
export type DefaultBody = z.infer<typeof DefaultBody>;

export const IndexerReport = z.object({
  elapsedMs: z.number().int(),
  error: z.string().nullish(),
  found: z.number().int(),
  id: z.string(),
  name: z.string(),
});
export type IndexerReport = z.infer<typeof IndexerReport>;

export const ManualAddBody = z.object({
  detailsUrl: z.string().nullish(),
  episode: z.number().int().nullish(),
  kind: z.string(),
  magnetOrUrl: z.string(),
  onlyFiles: z.array(z.number().int()).nullish(),
  protocol: z.string().nullish(),
  releaseTitle: z.string().nullish(),
  season: z.number().int().nullish(),
  title: z.string().nullish(),
  tmdbId: z.number().int().nullish(),
  year: z.number().int().nullish(),
});
export type ManualAddBody = z.infer<typeof ManualAddBody>;

export const ManualReleaseView = z.object({
  codec: z.string().nullish(),
  detailsUrl: z.string().nullish(),
  downloadUrl: z.string().nullish(),
  episode: z.number().int().nullish(),
  fullSeason: z.boolean(),
  guid: z.string(),
  indexerId: z.string(),
  indexerName: z.string(),
  leechers: z.number().int().nullish(),
  parsedTitle: z.string(),
  protocol: z.string(),
  publishedAt: z.string().nullish(),
  resolution: z.string().nullish(),
  season: z.number().int().nullish(),
  seeders: z.number().int().nullish(),
  sizeBytes: z.number().int().nullish(),
  source: z.string().nullish(),
  title: z.string(),
  year: z.number().int().nullish(),
});
export type ManualReleaseView = z.infer<typeof ManualReleaseView>;

export const ManualSearchBody = z.object({
  episode: z.number().int().nullish(),
  kind: z.string().nullish(),
  query: z.string(),
  season: z.number().int().nullish(),
});
export type ManualSearchBody = z.infer<typeof ManualSearchBody>;

export const ManualSearchView = z.object({
  indexers: z.array(IndexerReport),
  releases: z.array(ManualReleaseView),
});
export type ManualSearchView = z.infer<typeof ManualSearchView>;

export const NotStarted = z.enum(['busy', 'noIndexer', 'vpnClosed']);
export type NotStarted = z.infer<typeof NotStarted>;

export const Queued = z.object({
  id: z.string(),
});
export type Queued = z.infer<typeof Queued>;

export const RulesView = z.object({
  defaultProfile: z.string(),
  formats: z.unknown(),
  profiles: z.unknown(),
  qualities: z.unknown(),
  sizes: z.unknown(),
});
export type RulesView = z.infer<typeof RulesView>;

export const Started = z.object({
  reason: NotStarted.nullish(),
  started: z.boolean(),
  units: z.number().int().nullish(),
});
export type Started = z.infer<typeof Started>;

export const TestBody = z.object({
  name: z.string(),
  original: z.string().nullish(),
});
export type TestBody = z.infer<typeof TestBody>;

export const TorrentFileView = z.object({
  episode: z.number().int().nullish(),
  index: z.number().int(),
  isVideo: z.boolean(),
  path: z.string(),
  season: z.number().int().nullish(),
  sizeBytes: z.number().int(),
});
export type TorrentFileView = z.infer<typeof TorrentFileView>;

export const TorrentAnalysis = z.object({
  files: z.array(TorrentFileView),
  kind: z.string(),
  seasons: z.array(z.number().int()),
});
export type TorrentAnalysis = z.infer<typeof TorrentAnalysis>;

export function useManualSearch() {
  return useModuleMutation<ManualSearchBody, ManualSearchView>({
    method: 'POST',
    path: '/acquisition/search',
    params: [],
    body: 'fields',
    answer: ManualSearchView,
    touches: [],
  });
}

export function useAnalyze() {
  return useModuleMutation<AnalyzeBody, TorrentAnalysis>({
    method: 'POST',
    path: '/acquisition/analyze',
    params: [],
    body: 'fields',
    answer: TorrentAnalysis,
    touches: [],
  });
}

export function useManualAdd() {
  return useModuleMutation<ManualAddBody, Queued>({
    method: 'POST',
    path: '/acquisition/add',
    params: [],
    body: 'fields',
    answer: Queued,
    touches: [],
  });
}

export function useCutoffNow() {
  return useModuleMutation<void, Started>({
    method: 'POST',
    path: '/acquisition/cutoff/search-now',
    params: [],
    body: null,
    answer: Started,
    touches: ['/acquisition/cutoff'],
  });
}

export function useRules() {
  return useModuleQuery({ path: '/acquisition/rules', answer: RulesView });
}

const saveProfileBody = z.unknown();

export function useSaveProfile() {
  return useModuleMutation<{ id: string; body: z.infer<typeof saveProfileBody> }, Acknowledged>({
    method: 'PUT',
    path: '/acquisition/profiles/{id}',
    params: ['id'],
    body: 'value',
    answer: Acknowledged,
    touches: [],
  });
}

export function useDeleteProfile() {
  return useModuleMutation<{ id: string }, Acknowledged>({
    method: 'DELETE',
    path: '/acquisition/profiles/{id}',
    params: ['id'],
    body: null,
    answer: Acknowledged,
    touches: [],
  });
}

export function useMakeDefault() {
  return useModuleMutation<DefaultBody, Acknowledged>({
    method: 'PUT',
    path: '/acquisition/default-profile',
    params: [],
    body: 'fields',
    answer: Acknowledged,
    touches: [],
  });
}

const saveFormatBody = z.unknown();

export function useSaveFormat() {
  return useModuleMutation<{ id: string; body: z.infer<typeof saveFormatBody> }, Acknowledged>({
    method: 'PUT',
    path: '/acquisition/formats/{id}',
    params: ['id'],
    body: 'value',
    answer: Acknowledged,
    touches: [],
  });
}

export function useDeleteFormat() {
  return useModuleMutation<{ id: string }, Acknowledged>({
    method: 'DELETE',
    path: '/acquisition/formats/{id}',
    params: ['id'],
    body: null,
    answer: Acknowledged,
    touches: [],
  });
}

const saveSizesBody = z.unknown();

export function useSaveSizes() {
  return useModuleMutation<{ body: z.infer<typeof saveSizesBody> }, Acknowledged>({
    method: 'PUT',
    path: '/acquisition/sizes',
    params: [],
    body: 'value',
    answer: Acknowledged,
    touches: [],
  });
}

export function useBlocklist() {
  return useModuleQuery({ path: '/acquisition/blocklist', answer: z.array(Blocked) });
}

export function useUnblock() {
  return useModuleMutation<{ id: string }, Acknowledged>({
    method: 'DELETE',
    path: '/acquisition/blocklist/{id}',
    params: ['id'],
    body: null,
    answer: Acknowledged,
    touches: ['/acquisition/blocklist'],
  });
}

const testRulesAnswer = z.unknown();

export function useTestRules() {
  return useModuleMutation<TestBody, z.infer<typeof testRulesAnswer>>({
    method: 'POST',
    path: '/acquisition/rules/test',
    params: [],
    body: 'fields',
    answer: testRulesAnswer,
    touches: ['/acquisition/rules'],
  });
}

export function useCutoff() {
  return useModuleQuery({ path: '/acquisition/cutoff', answer: z.array(CutoffEntry) });
}
