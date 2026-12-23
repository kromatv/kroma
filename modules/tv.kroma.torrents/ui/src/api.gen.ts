// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const BulkActionResult = z.object({
  count: z.number().int(),
});
export type BulkActionResult = z.infer<typeof BulkActionResult>;

export const ClientTestResult = z.object({
  error: z.string().nullish(),
  ok: z.boolean(),
  version: z.string().nullish(),
});
export type ClientTestResult = z.infer<typeof ClientTestResult>;

export const FolderMapping = z.object({
  local: z.string(),
  remote: z.string(),
});
export type FolderMapping = z.infer<typeof FolderMapping>;

export const EngineState = z.enum(['ready', 'starting', 'stopped', 'unknown']);
export type EngineState = z.infer<typeof EngineState>;

export const DownloadClientView = z.object({
  builtin: z.boolean(),
  configuredSettings: z.array(z.string()),
  createdAt: z.number().int(),
  enabled: z.boolean(),
  folders: FolderMapping,
  hasPassword: z.boolean(),
  id: z.string(),
  kind: z.string(),
  name: z.string(),
  priority: z.number().int(),
  protocols: z.array(z.string()),
  startingForMs: z.number().int().nullish(),
  state: EngineState,
  url: z.string(),
  username: z.string(),
});
export type DownloadClientView = z.infer<typeof DownloadClientView>;

export const DownloadClientsView = z.object({
  clients: z.array(DownloadClientView),
});
export type DownloadClientsView = z.infer<typeof DownloadClientsView>;

export const LimitsView = z.object({
  downKbps: z.number().int(),
  maxActive: z.number().int(),
  upKbps: z.number().int(),
});
export type LimitsView = z.infer<typeof LimitsView>;

export const LinkBody = z.object({
  episodes: z.array(z.number().int()).nullish(),
  kind: z.string(),
  season: z.number().int().nullish(),
  title: z.string().nullish(),
  tmdbId: z.number().int(),
  year: z.number().int().nullish(),
});
export type LinkBody = z.infer<typeof LinkBody>;

export const NamingTemplatesView = z.object({
  case: z.string(),
  episodeFile: z.string(),
  movieFile: z.string(),
  movieFolder: z.string(),
  seasonFolder: z.string(),
  seriesFolder: z.string(),
});
export type NamingTemplatesView = z.infer<typeof NamingTemplatesView>;

export const SampleNames = z.object({
  episode: z.string(),
  movie: z.string(),
});
export type SampleNames = z.infer<typeof SampleNames>;

export const NamingView = z.object({
  sample: SampleNames,
  templates: NamingTemplatesView,
});
export type NamingView = z.infer<typeof NamingView>;

export const OrganizeMove = z.object({
  from: z.string(),
  kind: z.string(),
  title: z.string(),
  to: z.string(),
});
export type OrganizeMove = z.infer<typeof OrganizeMove>;

export const OrganizePlan = z.object({
  matching: z.number().int(),
  moves: z.array(OrganizeMove),
  totalFiles: z.number().int(),
});
export type OrganizePlan = z.infer<typeof OrganizePlan>;

export const OrganizeResult = z.object({
  errors: z.array(z.string()),
  failed: z.number().int(),
  moved: z.number().int(),
});
export type OrganizeResult = z.infer<typeof OrganizeResult>;

export const SaveDownloadClientBody = z.object({
  enabled: z.boolean().nullish(),
  folders: FolderMapping.nullish(),
  kind: z.string().nullish(),
  name: z.string().nullish(),
  password: z.string().nullish(),
  priority: z.number().int().nullish(),
  settings: z.record(z.string(),
  z.string()).nullish(),
  url: z.string().nullish(),
  username: z.string().nullish(),
});
export type SaveDownloadClientBody = z.infer<typeof SaveDownloadClientBody>;

export const TorrentFileView = z.object({
  episode: z.number().int().nullish(),
  index: z.number().int(),
  isVideo: z.boolean(),
  path: z.string(),
  season: z.number().int().nullish(),
  sizeBytes: z.number().int(),
});
export type TorrentFileView = z.infer<typeof TorrentFileView>;

export const TorrentContentsView = z.object({
  files: z.array(TorrentFileView),
  kind: z.string(),
  seasons: z.array(z.number().int()),
});
export type TorrentContentsView = z.infer<typeof TorrentContentsView>;

export function usePause() {
  return useModuleMutation<{ id: string }, void>({
    method: 'POST',
    path: '/downloads/{id}/pause',
    params: ['id'],
    body: null,
    answer: null,
    touches: [],
  });
}

export function useResume() {
  return useModuleMutation<{ id: string }, void>({
    method: 'POST',
    path: '/downloads/{id}/resume',
    params: ['id'],
    body: null,
    answer: null,
    touches: [],
  });
}

export function useReannounce() {
  return useModuleMutation<{ id: string }, void>({
    method: 'POST',
    path: '/downloads/{id}/reannounce',
    params: ['id'],
    body: null,
    answer: null,
    touches: [],
  });
}

export function useRetry() {
  return useModuleMutation<{ id: string }, void>({
    method: 'POST',
    path: '/downloads/{id}/retry',
    params: ['id'],
    body: null,
    answer: null,
    touches: [],
  });
}

export function usePauseAll() {
  return useModuleMutation<void, BulkActionResult>({
    method: 'POST',
    path: '/downloads/pause-all',
    params: [],
    body: null,
    answer: BulkActionResult,
    touches: [],
  });
}

export function useResumeAll() {
  return useModuleMutation<void, BulkActionResult>({
    method: 'POST',
    path: '/downloads/resume-all',
    params: [],
    body: null,
    answer: BulkActionResult,
    touches: [],
  });
}

export function useReannounceAll() {
  return useModuleMutation<void, BulkActionResult>({
    method: 'POST',
    path: '/downloads/reannounce',
    params: [],
    body: null,
    answer: BulkActionResult,
    touches: [],
  });
}

export function useClients() {
  return useModuleQuery({ path: '/download-clients', answer: DownloadClientsView });
}

export function useCreateClient() {
  return useModuleMutation<SaveDownloadClientBody, DownloadClientView>({
    method: 'POST',
    path: '/download-clients',
    params: [],
    body: 'fields',
    answer: DownloadClientView,
    touches: ['/download-clients'],
  });
}

export function useUpdateClient() {
  return useModuleMutation<{ id: string } & SaveDownloadClientBody, DownloadClientView>({
    method: 'PUT',
    path: '/download-clients/{id}',
    params: ['id'],
    body: 'fields',
    answer: DownloadClientView,
    touches: ['/download-clients'],
  });
}

export function useDeleteClient() {
  return useModuleMutation<{ id: string }, void>({
    method: 'DELETE',
    path: '/download-clients/{id}',
    params: ['id'],
    body: null,
    answer: null,
    touches: ['/download-clients'],
  });
}

export function useTestClient() {
  return useModuleMutation<{ id: string }, ClientTestResult>({
    method: 'POST',
    path: '/download-clients/{id}/test',
    params: ['id'],
    body: null,
    answer: ClientTestResult,
    touches: ['/download-clients'],
  });
}

export function useContents(params: { id: string }) {
  return useModuleQuery({ path: '/downloads/{id}/contents', answer: TorrentContentsView }, params);
}

export function useLimits() {
  return useModuleQuery({ path: '/downloads/limits', answer: LimitsView });
}

export function useSaveLimits() {
  return useModuleMutation<LimitsView, LimitsView>({
    method: 'PUT',
    path: '/downloads/limits',
    params: [],
    body: 'fields',
    answer: LimitsView,
    touches: ['/downloads/limits'],
  });
}

export function useLink() {
  return useModuleMutation<{ id: string } & LinkBody, void>({
    method: 'PUT',
    path: '/downloads/{id}/link',
    params: ['id'],
    body: 'fields',
    answer: null,
    touches: [],
  });
}

export function useNaming() {
  return useModuleQuery({ path: '/organize/naming', answer: NamingView });
}

export function useSaveNaming() {
  return useModuleMutation<NamingTemplatesView, void>({
    method: 'PUT',
    path: '/organize/naming',
    params: [],
    body: 'fields',
    answer: null,
    touches: ['/organize/naming'],
  });
}

export function useSample() {
  return useModuleMutation<NamingTemplatesView, SampleNames>({
    method: 'POST',
    path: '/organize/sample',
    params: [],
    body: 'fields',
    answer: SampleNames,
    touches: [],
  });
}

export function usePreview() {
  return useModuleQuery({ path: '/organize/preview', answer: OrganizePlan });
}

export function useApply() {
  return useModuleMutation<void, OrganizeResult>({
    method: 'POST',
    path: '/organize/apply',
    params: [],
    body: null,
    answer: OrganizeResult,
    touches: [],
  });
}
