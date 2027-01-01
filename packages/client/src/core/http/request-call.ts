import type { z } from 'zod';
import { buildPath } from './path';
import { queryString } from './query';
import type { RequestOptions } from './request-options';

const JSON_HEADERS = { 'content-type': 'application/json' };

export type ResponseSchema = z.ZodType;

/** The options of a call once its path's own parameters are erased. */
export type CallOptions = RequestOptions & { params?: Record<string, string | number> };

export type CallArguments = readonly (ResponseSchema | CallOptions | undefined)[];

export interface Call {
  /** The path with its parameters and its query filled in. */
  target: string;
  response: ResponseSchema | undefined;
  options: CallOptions | undefined;
}

const isSchema = (value: CallArguments[number]): value is ResponseSchema =>
  value !== undefined && '_zod' in value;

const isOptions = (value: CallArguments[number]): value is CallOptions =>
  value !== undefined && !isSchema(value);

export function targetOf(template: string, options?: CallOptions): string {
  return `${buildPath(template, options?.params)}${queryString(options?.query)}`;
}

/** Reads the arguments after a verb's path: a response schema, the options,
 *  both or neither. */
export function callOf(template: string, rest: CallArguments): Call {
  const options = rest.find(isOptions);
  return { target: targetOf(template, options), response: rest.find(isSchema), options };
}

function headersOf(options?: CallOptions): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(options?.headers ?? {})) {
    if (value !== undefined) {
      headers[name] = value;
    }
  }
  return headers;
}

export function readInit(options?: CallOptions): RequestInit {
  return { headers: headersOf(options), cache: options?.cache };
}

export function writeInit(method: string, options?: CallOptions): RequestInit {
  const headers = headersOf(options);
  const init = { method, headers, ...(options?.keepalive && { keepalive: true }) };
  if (options?.body === undefined) {
    return init;
  }
  return { ...init, headers: { ...JSON_HEADERS, ...headers }, body: JSON.stringify(options.body) };
}

export function uploadInit(file: Blob, options?: CallOptions): RequestInit {
  return {
    method: 'POST',
    headers: { 'content-type': file.type || 'application/octet-stream', ...headersOf(options) },
    body: file,
    signal: options?.signal,
  };
}

/** The init of a call whose answer is read as it comes, whatever it holds. */
export function rawInit(options?: CallOptions): RequestInit {
  return { headers: headersOf(options), signal: options?.signal };
}
