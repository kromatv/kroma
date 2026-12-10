// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const Account = z.object({
  serverNetwork: z.boolean(),
});
export type Account = z.infer<typeof Account>;

export const Address = z.object({
  address: z.string(),
  television: z.string().nullish(),
});
export type Address = z.infer<typeof Address>;

export const Automation = z.object({
  homeAssistantUrl: z.string().nullish(),
  mqttBroker: z.string().nullish(),
  mqttPasswordSet: z.boolean(),
  mqttTopic: z.string().nullish(),
  mqttUser: z.string().nullish(),
  sendTitle: z.boolean(),
  webhookUrl: z.string().nullish(),
});
export type Automation = z.infer<typeof Automation>;

export const Bridge = z.object({
  address: z.string(),
  id: z.string(),
  name: z.string(),
  television: z.string().nullish(),
  televisionName: z.string().nullish(),
});
export type Bridge = z.infer<typeof Bridge>;

export const Delivery = z.object({
  delivered: z.boolean(),
  to: z.string(),
});
export type Delivery = z.infer<typeof Delivery>;

export const Found = z.object({
  address: z.string(),
  id: z.string(),
});
export type Found = z.infer<typeof Found>;

export const HueScene = z.object({
  id: z.string(),
  name: z.string(),
});
export type HueScene = z.infer<typeof HueScene>;

export const HueGroup = z.object({
  id: z.string(),
  name: z.string(),
  scenes: z.array(HueScene),
});
export type HueGroup = z.infer<typeof HueGroup>;

export const Groups = z.object({
  groups: z.array(HueGroup),
  reachable: z.boolean(),
});
export type Groups = z.infer<typeof Groups>;

export const NewAutomation = z.object({
  homeAssistantUrl: z.string().nullish(),
  mqttBroker: z.string().nullish(),
  mqttPassword: z.string().nullish(),
  mqttTopic: z.string().nullish(),
  mqttUser: z.string().nullish(),
  sendTitle: z.boolean(),
  webhookUrl: z.string().nullish(),
});
export type NewAutomation = z.infer<typeof NewAutomation>;

export const NewRule = z.object({
  brightness: z.number().int().nullish(),
  event: z.string(),
  light: z.string(),
  lightName: z.string(),
  room: z.string(),
  scene: z.string().nullish(),
  sceneName: z.string().nullish(),
  seconds: z.number().int(),
});
export type NewRule = z.infer<typeof NewRule>;

export const Placed = z.object({
  id: z.string(),
  name: z.string(),
  room: z.string().nullish(),
  seenAt: z.number().int(),
});
export type Placed = z.infer<typeof Placed>;

export const Placement = z.object({
  id: z.string(),
  room: z.string(),
});
export type Placement = z.infer<typeof Placement>;

export const Rule = z.object({
  brightness: z.number().int().nullish(),
  event: z.string(),
  id: z.number().int(),
  light: z.string(),
  lightName: z.string(),
  room: z.string(),
  scene: z.string().nullish(),
  sceneName: z.string().nullish(),
  seconds: z.number().int(),
});
export type Rule = z.infer<typeof Rule>;

export const Target = z.object({
  light: z.string(),
  lightName: z.string(),
  room: z.string(),
});
export type Target = z.infer<typeof Target>;

export const Television = z.object({
  id: z.string(),
  name: z.string(),
});
export type Television = z.infer<typeof Television>;

export function useAccount() {
  return useModuleQuery({ path: '/account', answer: Account });
}

export function useAutomation() {
  return useModuleQuery({ path: '/automation', answer: Automation });
}

export function useSetAutomation() {
  return useModuleMutation<NewAutomation, Automation>({
    method: 'PUT',
    path: '/automation',
    params: [],
    body: 'fields',
    answer: Automation,
    touches: ['/automation'],
  });
}

export function useList() {
  return useModuleQuery({ path: '/devices', answer: z.array(Placed) });
}

export function usePlace() {
  return useModuleMutation<Placement, void>({
    method: 'PUT',
    path: '/devices/room',
    params: [],
    body: 'fields',
    answer: null,
    touches: ['/devices'],
  });
}

const rehearseAnswer = z.array(Delivery);

export function useRehearse() {
  return useModuleMutation<void, z.infer<typeof rehearseAnswer>>({
    method: 'POST',
    path: '/rehearse',
    params: [],
    body: null,
    answer: rehearseAnswer,
    touches: [],
  });
}

const searchAnswer = z.array(Found);

export function useSearch() {
  return useModuleMutation<void, z.infer<typeof searchAnswer>>({
    method: 'POST',
    path: '/hue/search',
    params: [],
    body: null,
    answer: searchAnswer,
    touches: [],
  });
}

export function usePair() {
  return useModuleMutation<Address, Bridge>({
    method: 'POST',
    path: '/hue/bridge',
    params: [],
    body: 'fields',
    answer: Bridge,
    touches: ['/hue/bridge'],
  });
}

export function useBridge() {
  return useModuleQuery({ path: '/hue/bridge', answer: Bridge.nullable() });
}

export function useUnpair() {
  return useModuleMutation<void, void>({
    method: 'DELETE',
    path: '/hue/bridge',
    params: [],
    body: null,
    answer: null,
    touches: ['/hue/bridge'],
  });
}

export function useGroups() {
  return useModuleQuery({ path: '/hue/groups', answer: Groups });
}

export function useTelevisions() {
  return useModuleQuery({ path: '/hue/televisions', answer: z.array(Television) });
}

export function useRules() {
  return useModuleQuery({ path: '/rules', answer: z.array(Rule) });
}

export function useAddRule() {
  return useModuleMutation<NewRule, Rule>({
    method: 'POST',
    path: '/rules',
    params: [],
    body: 'fields',
    answer: Rule,
    touches: ['/rules'],
  });
}

export function useRemoveRule() {
  return useModuleMutation<{ id: number }, void>({
    method: 'DELETE',
    path: '/rules/{id}',
    params: ['id'],
    body: null,
    answer: null,
    touches: ['/rules'],
  });
}

const cinemaAnswer = z.array(Rule);

export function useCinema() {
  return useModuleMutation<Target, z.infer<typeof cinemaAnswer>>({
    method: 'POST',
    path: '/rules/cinema',
    params: [],
    body: 'fields',
    answer: cinemaAnswer,
    touches: ['/rules'],
  });
}
