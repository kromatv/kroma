// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const Activation = z.object({
  direct: z.boolean(),
  key: z.string(),
});
export type Activation = z.infer<typeof Activation>;

export const Attaching = z.object({
  domain: z.string().nullish(),
});
export type Attaching = z.infer<typeof Attaching>;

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

export const Every = z.enum(['year', 'month']);
export type Every = z.infer<typeof Every>;

export const Place = z.object({
  city: z.string().nullish(),
  country: z.string(),
  id: z.string(),
});
export type Place = z.infer<typeof Place>;

export const Whereabouts = z.object({
  at: z.string().nullish(),
  chosen: z.string().nullish(),
  open: z.array(Place),
});
export type Whereabouts = z.infer<typeof Whereabouts>;

export const LicenceState = z.enum(['active', 'slowed', 'blocked', 'ended']);
export type LicenceState = z.infer<typeof LicenceState>;

export const SlowedBy = z.enum(['volume', 'operator']);
export type SlowedBy = z.infer<typeof SlowedBy>;

export const Standing = z.object({
  bps: z.number().int().nullish(),
  reason: z.string().nullish(),
  state: LicenceState,
  why: SlowedBy.nullish(),
});
export type Standing = z.infer<typeof Standing>;

export const Traffic = z.object({
  included: z.number().int().nullish(),
  resetsAt: z.number().int(),
  used: z.number().int(),
});
export type Traffic = z.infer<typeof Traffic>;

export const Licence = z.object({
  endsAt: z.number().int().nullish(),
  isManaged: z.boolean(),
  name: z.string().nullish(),
  paidUntil: z.number().int().nullish(),
  place: Whereabouts.nullish(),
  plan: z.string(),
  renews: z.boolean(),
  standing: Standing,
  traffic: Traffic,
});
export type Licence = z.infer<typeof Licence>;

export const Naming = z.object({
  name: z.string().nullish(),
});
export type Naming = z.infer<typeof Naming>;

export const Price = z.object({
  amount: z.number().int(),
  currencies: z.array(z.string()),
});
export type Price = z.infer<typeof Price>;

export const Plan = z.object({
  bps: z.number().int(),
  id: z.string(),
  isAvailable: z.boolean(),
  monthly: Price.nullish(),
  monthlyBytes: z.number().int(),
  yearly: Price,
});
export type Plan = z.infer<typeof Plan>;

export const Problem = z.enum(['unsupported', 'unreachable', 'unknownKey', 'alreadyLicensed', 'movedTooOften', 'noLicence', 'notOnSale', 'notPaidHere', 'tooManyRequests', 'nameInvalid', 'nameRefused', 'nameTaken', 'renamedTooOften', 'domainInvalid', 'domainElsewhere', 'refused']);
export type Problem = z.infer<typeof Problem>;

export const PlusView = z.object({
  isBuying: z.boolean(),
  isSupported: z.boolean(),
  isUnpaid: z.boolean(),
  licence: Licence.nullish(),
  problem: Problem.nullish(),
});
export type PlusView = z.infer<typeof PlusView>;

export const PlusOutcome = z.object({
  key: z.string().nullish(),
  problem: Problem.nullish(),
  url: z.string().nullish(),
  view: PlusView,
});
export type PlusOutcome = z.infer<typeof PlusOutcome>;

export const PriceList = z.object({
  plans: z.array(Plan),
  soldIn: z.array(z.string()),
});
export type PriceList = z.infer<typeof PriceList>;

export const Purchase = z.object({
  direct: z.boolean(),
  every: Every,
  plan: z.string(),
});
export type Purchase = z.infer<typeof Purchase>;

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

export const Settling = z.object({
  place: z.string().nullish(),
});
export type Settling = z.infer<typeof Settling>;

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

export function usePlus() {
  return useModuleQuery({ path: '/plus', answer: PlusView });
}

export function usePlans() {
  return useModuleQuery({ path: '/plus/plans', answer: PriceList });
}

export function useActivate() {
  return useModuleMutation<Activation, PlusOutcome>({
    method: 'PUT',
    path: '/plus/key',
    params: [],
    body: 'fields',
    answer: PlusOutcome,
    touches: ['/plus'],
  });
}

export function useNewKey() {
  return useModuleMutation<void, PlusOutcome>({
    method: 'POST',
    path: '/plus/key',
    params: [],
    body: null,
    answer: PlusOutcome,
    touches: ['/plus'],
  });
}

export function useRelease() {
  return useModuleMutation<void, PlusOutcome>({
    method: 'DELETE',
    path: '/plus/key',
    params: [],
    body: null,
    answer: PlusOutcome,
    touches: ['/plus'],
  });
}

export function useRename() {
  return useModuleMutation<Naming, PlusOutcome>({
    method: 'PUT',
    path: '/plus/name',
    params: [],
    body: 'fields',
    answer: PlusOutcome,
    touches: ['/plus'],
  });
}

export function useAttach() {
  return useModuleMutation<Attaching, PlusOutcome>({
    method: 'PUT',
    path: '/plus/domain',
    params: [],
    body: 'fields',
    answer: PlusOutcome,
    touches: ['/plus'],
  });
}

export function useSettle() {
  return useModuleMutation<Settling, PlusOutcome>({
    method: 'PUT',
    path: '/plus/place',
    params: [],
    body: 'fields',
    answer: PlusOutcome,
    touches: ['/plus'],
  });
}

export function useBuy() {
  return useModuleMutation<Purchase, PlusOutcome>({
    method: 'POST',
    path: '/plus/purchase',
    params: [],
    body: 'fields',
    answer: PlusOutcome,
    touches: ['/plus'],
  });
}

export function useManage() {
  return useModuleMutation<void, PlusOutcome>({
    method: 'POST',
    path: '/plus/management',
    params: [],
    body: null,
    answer: PlusOutcome,
    touches: ['/plus'],
  });
}
