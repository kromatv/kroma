// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation } from '@kromatv/module-sdk';
import { z } from 'zod';

export const SaveVpnBody = z.object({
  localPort: z.number().int().nullish(),
  wgConfig: z.string().nullish(),
});
export type SaveVpnBody = z.infer<typeof SaveVpnBody>;

export const SaveVpnResult = z.object({
  ok: z.boolean(),
  wgConfigured: z.boolean(),
});
export type SaveVpnResult = z.infer<typeof SaveVpnResult>;

export const VpnTestResult = z.object({
  directIp: z.string().nullish(),
  error: z.string().nullish(),
  proxiedIp: z.string().nullish(),
  sealed: z.boolean(),
});
export type VpnTestResult = z.infer<typeof VpnTestResult>;

export function useSave() {
  return useModuleMutation<SaveVpnBody, SaveVpnResult>({
    method: 'PUT',
    path: '/vpn',
    params: [],
    body: 'fields',
    answer: SaveVpnResult,
    touches: [],
  });
}

export function useTest() {
  return useModuleMutation<void, VpnTestResult>({
    method: 'POST',
    path: '/vpn/test',
    params: [],
    body: null,
    answer: VpnTestResult,
    touches: [],
  });
}

export function useDisconnect() {
  return useModuleMutation<void, void>({
    method: 'DELETE',
    path: '/vpn/mullvad',
    params: [],
    body: null,
    answer: null,
    touches: [],
  });
}
