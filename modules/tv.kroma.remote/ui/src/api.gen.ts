// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const DirectState = z.enum(['off', 'httpsOff', 'searching', 'noRouter', 'open', 'taken', 'refused', 'unreachable']);
export type DirectState = z.infer<typeof DirectState>;

export const DirectStatus = z.object({
  address: z.string().nullish(),
  behindAnotherRouter: z.boolean(),
  certifiable: z.boolean(),
  detail: z.string().nullish(),
  state: DirectState,
});
export type DirectStatus = z.infer<typeof DirectStatus>;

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
  direct: z.boolean(),
  directStatus: DirectStatus,
  enabled: z.boolean(),
  hasToken: z.boolean(),
  status: RemoteStatus,
  url: z.string(),
});
export type RemoteAccessView = z.infer<typeof RemoteAccessView>;

export const RemoteSettings = z.object({
  direct: z.boolean().nullish(),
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
