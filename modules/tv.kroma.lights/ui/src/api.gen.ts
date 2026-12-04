// Written by the kroma CLI from the routes this module's server declares.
// `kroma dev`, `kroma build` and `kroma check` refresh it. Do not edit.

import { useModuleMutation, useModuleQuery } from '@kromatv/module-sdk';
import { z } from 'zod';

export const Delivery = z.object({
  delivered: z.boolean(),
  to: z.string(),
});
export type Delivery = z.infer<typeof Delivery>;

export const Placed = z.object({
  id: z.string(),
  name: z.string(),
  room: z.string().nullish(),
  seenAt: z.number().int(),
});
export type Placed = z.infer<typeof Placed>;

export const Room = z.object({
  room: z.string(),
});
export type Room = z.infer<typeof Room>;

export function useList() {
  return useModuleQuery({ path: '/devices', answer: z.array(Placed) });
}

export function usePlace() {
  return useModuleMutation<{ id: string } & Room, void>({
    method: 'PUT',
    path: '/devices/{id}/room',
    params: ['id'],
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
