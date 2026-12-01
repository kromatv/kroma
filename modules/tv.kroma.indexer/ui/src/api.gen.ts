// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const SettingOption = z.object({
  label: z.string(),
  value: z.string(),
});
export type SettingOption = z.infer<typeof SettingOption>;

export const IndexerDefinitionSettingView = z.object({
  default: z.string().nullish(),
  kind: z.string(),
  label: z.string(),
  name: z.string(),
  options: z.array(SettingOption),
});
export type IndexerDefinitionSettingView = z.infer<typeof IndexerDefinitionSettingView>;

export const IndexerDefinitionDetailView = z.object({
  description: z.string(),
  id: z.string(),
  kind: z.string(),
  links: z.array(z.string()),
  name: z.string(),
  settings: z.array(IndexerDefinitionSettingView),
});
export type IndexerDefinitionDetailView = z.infer<typeof IndexerDefinitionDetailView>;

export const IndexerDefinitionView = z.object({
  description: z.string(),
  id: z.string(),
  kind: z.string(),
  language: z.string(),
  links: z.array(z.string()),
  name: z.string(),
});
export type IndexerDefinitionView = z.infer<typeof IndexerDefinitionView>;

export const IndexerDefinitionsView = z.object({
  definitions: z.array(IndexerDefinitionView),
  failedAt: z.number().int().nullish(),
  failure: z.string().nullish(),
  synced: z.boolean(),
  syncedAt: z.number().int().nullish(),
});
export type IndexerDefinitionsView = z.infer<typeof IndexerDefinitionsView>;

export const IndexerTestResult = z.object({
  error: z.string().nullish(),
  latencyMs: z.number().int(),
  ok: z.boolean(),
  serverTitle: z.string().nullish(),
  supportsTmdb: z.boolean(),
});
export type IndexerTestResult = z.infer<typeof IndexerTestResult>;

export const IndexerView = z.object({
  categories: z.array(z.number().int()),
  configuredSettings: z.array(z.string()),
  createdAt: z.number().int(),
  definitionId: z.string().nullish(),
  enabled: z.boolean(),
  hasApiKey: z.boolean(),
  id: z.string(),
  kind: z.string(),
  lastError: z.string().nullish(),
  lastOkAt: z.number().int().nullish(),
  name: z.string(),
  priority: z.number().int(),
  url: z.string(),
});
export type IndexerView = z.infer<typeof IndexerView>;

export const IndexersView = z.object({
  indexers: z.array(IndexerView),
});
export type IndexersView = z.infer<typeof IndexersView>;

export const SaveIndexerBody = z.object({
  apiKey: z.string().nullish(),
  categories: z.array(z.number().int()).nullish(),
  definitionId: z.string().nullish(),
  enabled: z.boolean().nullish(),
  kind: z.string().nullish(),
  name: z.string().nullish(),
  priority: z.number().int().nullish(),
  settings: z.record(z.string(),
  z.string()).nullish(),
  url: z.string().nullish(),
});
export type SaveIndexerBody = z.infer<typeof SaveIndexerBody>;

export function useIndexers() {
  return useModuleQuery({ path: '/indexers', answer: IndexersView });
}

export function useAddIndexer() {
  return useModuleMutation<SaveIndexerBody, IndexerView>({
    method: 'POST',
    path: '/indexers',
    params: [],
    body: 'fields',
    answer: IndexerView,
    touches: ['/indexers'],
  });
}

export function useUpdateIndexer() {
  return useModuleMutation<{ id: string } & SaveIndexerBody, IndexerView>({
    method: 'PUT',
    path: '/indexers/{id}',
    params: ['id'],
    body: 'fields',
    answer: IndexerView,
    touches: ['/indexers'],
  });
}

export function useRemoveIndexer() {
  return useModuleMutation<{ id: string }, IndexersView>({
    method: 'DELETE',
    path: '/indexers/{id}',
    params: ['id'],
    body: null,
    answer: IndexersView,
    touches: ['/indexers'],
  });
}

export function useTestIndexer() {
  return useModuleMutation<{ id: string }, IndexerTestResult>({
    method: 'POST',
    path: '/indexers/{id}/test',
    params: ['id'],
    body: null,
    answer: IndexerTestResult,
    touches: ['/indexers'],
  });
}

export function useDefinitions() {
  return useModuleQuery({ path: '/indexers/definitions', answer: IndexerDefinitionsView });
}

export function useDefinition(params: { id: string }) {
  return useModuleQuery({ path: '/indexers/definitions/{id}', answer: IndexerDefinitionDetailView }, params);
}
