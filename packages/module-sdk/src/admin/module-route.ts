import { apiErrorText } from '@kromatv/client';
import type { ModuleApi, ModuleId } from '@kromatv/client/modules';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { z } from 'zod';
import { useModuleApi, useScopedModuleId, useT } from '../scope';

export type RouteParams = Readonly<Record<string, string | number>>;

type RouteInput = Readonly<Record<string, unknown>>;

/** A `GET` route of this module, as its generated client describes it. */
export interface QueryRoute<Answer> {
  path: string;
  answer: z.ZodType<Answer>;
}

/** A route that changes something. `body` says where its input carries the
 *  JSON body: as the fields beside the path parameters, under `body`, or
 *  nowhere. `touches` are the `GET` routes it refreshes once it answers. */
export interface MutationRoute<Answer> {
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  params: readonly string[];
  body: 'fields' | 'value' | null;
  answer: z.ZodType<Answer> | null;
  touches: readonly string[];
}

export interface ModuleMutation<Input, Answer> {
  run: (input: Input) => Promise<Answer | undefined>;
  busy: boolean;
  error: string | null;
}

/** `path` with each `{name}` replaced by its value in `params`, encoded. A
 *  `{*name}` keeps the slashes its value holds. */
export function routePath(path: string, params: RouteParams): string {
  return path.replaceAll(/\{(\*?)(\w+)\}/g, (_match, wildcard: string, name: string) => {
    const value = String(params[name] ?? '');
    return wildcard
      ? value.split('/').map(encodeURIComponent).join('/')
      : encodeURIComponent(value);
  });
}

function nothing(): undefined {
  return undefined;
}

function keyOf(id: ModuleId, path: string): readonly string[] {
  return ['admin', 'module', id, path];
}

function inputOf(input: RouteInput | void): RouteInput {
  return input instanceof Object ? input : {};
}

function paramsOf(names: readonly string[], input: RouteInput): RouteParams {
  const params: Record<string, string | number> = {};
  for (const name of names) {
    const value = input[name];
    if (typeof value === 'string' || typeof value === 'number') {
      params[name] = value;
    }
  }
  return params;
}

function bodyOf(route: MutationRoute<unknown>, input: RouteInput): unknown {
  if (route.body === 'fields') {
    return Object.fromEntries(
      Object.entries(input).filter(([name]) => !route.params.includes(name)),
    );
  }
  return route.body === 'value' ? input.body : undefined;
}

function send<Answer>(
  api: ModuleApi,
  route: MutationRoute<Answer>,
  input: RouteInput,
): Promise<Answer | undefined> {
  const path = routePath(route.path, paramsOf(route.params, input));
  const body = bodyOf(route, input);
  const { answer } = route;
  if (route.method === 'POST') {
    return answer ? api.post(path, body, answer) : api.post(path, body).then(nothing);
  }
  if (route.method === 'PUT') {
    return answer ? api.put(path, body, answer) : api.put(path, body).then(nothing);
  }
  return answer ? api.delete(path, answer) : api.delete(path).then(nothing);
}

/** Reads a `GET` route of this module through the host's query cache, keyed by
 *  the route with its parameters. It suspends until the first answer, and a
 *  failure reaches the error boundary the host wraps every module page in. */
export function useModuleQuery<Answer>(
  route: QueryRoute<Answer>,
  params: RouteParams = {},
): Answer {
  const api = useModuleApi();
  const id = useScopedModuleId();
  const path = routePath(route.path, params);
  const { data } = useSuspenseQuery({
    queryKey: keyOf(id, path),
    queryFn: () => api.get(path, route.answer),
  });
  return data;
}

/** Calls a route of this module that changes something, with its path
 *  parameters and its body as one input, or none. `run` never throws: a failure
 *  is `error`, the server's message or a generic one, and an answer refreshes
 *  the `GET` routes the route touches, with the same parameters. */
export function useModuleMutation<Input extends RouteInput | void, Answer>(
  route: MutationRoute<Answer>,
): ModuleMutation<Input, Answer> {
  const api = useModuleApi();
  const id = useScopedModuleId();
  const t = useT();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (input: Input) => send(api, route, inputOf(input)),
    onSuccess: (_answer, input) =>
      Promise.all(
        route.touches.map((touched) =>
          queryClient.invalidateQueries({
            queryKey: keyOf(id, routePath(touched, paramsOf(route.params, inputOf(input)))),
          }),
        ),
      ),
  });
  const { mutateAsync } = mutation;
  const run = useCallback(
    (input: Input) => mutateAsync(input).catch(() => undefined),
    [mutateAsync],
  );
  const error = mutation.error ? apiErrorText(mutation.error, t('modules.actionFailed')) : null;
  return { run, busy: mutation.isPending, error };
}
