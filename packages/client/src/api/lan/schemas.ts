import { z } from 'zod';
import { brandedId } from '../../core/ids';
import { ModuleId } from '../modules/ids';

/** One request a module has open against a television. */
export const LanRequestId = brandedId('LanRequestId');
export type LanRequestId = z.infer<typeof LanRequestId>;

/** The longest body a request carries; the server refuses a longer one before
 * a television sees it. */
export const LAN_MAX_BODY = 64 * 1024;

/** The most headers a request carries; the server refuses more before a
 * television sees them. */
export const LAN_MAX_HEADERS = 16;

/** The headers a device asks for, such as its key, by name. */
export const LanHeaders = z
  .record(z.string().nonempty().max(64), z.string().max(1024))
  .refine((headers) => Object.keys(headers).length <= LAN_MAX_HEADERS);
export type LanHeaders = z.infer<typeof LanHeaders>;

/** The methods a request through a television may use. */
export const LanMethod = z.enum(['GET', 'PUT', 'POST', 'DELETE']);
export type LanMethod = z.infer<typeof LanMethod>;

/** Why a request through a television came back with no answer. */
export const LanFailure = z.enum([
  'absent',
  'busy',
  'silent',
  'otherKey',
  'unreachable',
  'declined',
  'refused',
  'undeclared',
]);
export type LanFailure = z.infer<typeof LanFailure>;

/** The frame the server pushes down a television's event socket when a module
 * asks it to make an HTTPS request on its own network. `key`, when given, is the
 * one the device's certificate must carry. */
export const LanRequest = z.object({
  type: z.literal('lan.request'),
  requestId: LanRequestId,
  module: ModuleId,
  url: z.string().max(2048),
  method: LanMethod,
  headers: LanHeaders.optional(),
  body: z.string().max(LAN_MAX_BODY).optional(),
  key: z.string().max(128).optional(),
});
export type LanRequest = z.infer<typeof LanRequest>;

/** What a device answered, with the key its certificate carries. */
export const LanAnswer = z.object({
  status: z.number().int(),
  body: z.string(),
  key: z.string(),
});
export type LanAnswer = z.infer<typeof LanAnswer>;

/** What a television says up its event socket: that it can make such requests,
 * and how each one ended. */
export const LanClientMessage = z.union([
  z.object({ type: z.literal('lan.hello') }),
  LanAnswer.extend({ type: z.literal('lan.answer'), requestId: LanRequestId }),
  z.object({ type: z.literal('lan.answer'), requestId: LanRequestId, failure: LanFailure }),
]);
export type LanClientMessage = z.infer<typeof LanClientMessage>;
