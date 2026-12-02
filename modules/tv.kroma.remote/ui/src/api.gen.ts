// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const RemoteStatus = z.object({
  binaryFound: z.boolean(),
  binaryVersion: z.string().nullish(),
  connecting: z.boolean(),
  connections: z.number().int(),
  lastError: z.string().nullish(),
  logs: z.array(z.string()),
  refusal: z.string().nullish(),
  running: z.boolean(),
  since: z.string().nullish(),
});
export type RemoteStatus = z.infer<typeof RemoteStatus>;

export const RemoteAccessView = z.object({
  enabled: z.boolean(),
  hasToken: z.boolean(),
  status: RemoteStatus,
  url: z.string(),
});
export type RemoteAccessView = z.infer<typeof RemoteAccessView>;

export const RemoteSettings = z.object({
  enabled: z.boolean(),
  token: z.string().nullish(),
  url: z.string(),
});
export type RemoteSettings = z.infer<typeof RemoteSettings>;

export function useStatus() {
  return useModuleQuery({ path: '/remote', answer: RemoteAccessView });
}

export function useSave() {
  return useModuleMutation<RemoteSettings, RemoteAccessView>({
    method: 'PUT',
    path: '/remote',
    params: [],
    body: 'fields',
    answer: RemoteAccessView,
    touches: ['/remote'],
  });
}
