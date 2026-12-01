// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const InstallStatus = z.enum(['none', 'installing', 'installed', 'failed']);
export type InstallStatus = z.infer<typeof InstallStatus>;

export const Install = z.object({
  at: z.string().nullish(),
  message: z.string().nullish(),
  status: InstallStatus,
});
export type Install = z.infer<typeof Install>;

export const Device = z.object({
  developerEnabled: z.boolean(),
  install: Install,
  ip: z.string(),
  lastSeen: z.string(),
  model: z.string(),
  name: z.string(),
  serial: z.string(),
  softwareVersion: z.string(),
});
export type Device = z.infer<typeof Device>;

export const NewDevice = z.object({
  ip: z.string(),
});
export type NewDevice = z.infer<typeof NewDevice>;

export const Password = z.object({
  password: z.string(),
});
export type Password = z.infer<typeof Password>;

export const RokuView = z.object({
  devices: z.array(Device),
  hasPassword: z.boolean(),
  serverUrl: z.string().nullish(),
});
export type RokuView = z.infer<typeof RokuView>;

export function useStatus() {
  return useModuleQuery({ path: '/roku', answer: RokuView });
}

export function useSavePassword() {
  return useModuleMutation<Password, RokuView>({
    method: 'PUT',
    path: '/roku',
    params: [],
    body: 'fields',
    answer: RokuView,
    touches: ['/roku'],
  });
}

export function useScan() {
  return useModuleMutation<void, RokuView>({
    method: 'POST',
    path: '/roku/scan',
    params: [],
    body: null,
    answer: RokuView,
    touches: ['/roku'],
  });
}

export function useAdd() {
  return useModuleMutation<NewDevice, RokuView>({
    method: 'POST',
    path: '/roku/add',
    params: [],
    body: 'fields',
    answer: RokuView,
    touches: ['/roku'],
  });
}

export function useInstall() {
  return useModuleMutation<{ serial: string }, RokuView>({
    method: 'POST',
    path: '/roku/{serial}/install',
    params: ['serial'],
    body: null,
    answer: RokuView,
    touches: ['/roku'],
  });
}

export function useLaunch() {
  return useModuleMutation<{ serial: string }, RokuView>({
    method: 'POST',
    path: '/roku/{serial}/launch',
    params: ['serial'],
    body: null,
    answer: RokuView,
    touches: ['/roku'],
  });
}
