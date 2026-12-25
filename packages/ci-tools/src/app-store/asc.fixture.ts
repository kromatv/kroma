import type { z } from 'zod';
import type { AscEditor } from '../testflight/asc-client';

/** An App Store Connect that answers a GET or a creation from `answers`, by the start of its path, and keeps every change. */
export function fakeEditor(answers: Record<string, unknown[]>) {
  const changes: [verb: string, path: string, body?: unknown][] = [];
  const next = (path: string): unknown => {
    const key = Object.keys(answers).find((start) => path.startsWith(start));
    const queue = key === undefined ? undefined : answers[key];
    if (!queue || queue.length === 0) {
      throw new Error(`no answer for ${path}`);
    }
    return queue.length > 1 ? queue.shift() : queue[0];
  };
  const asc: AscEditor = {
    get: async <T>(path: string, schema: z.ZodType<T>) => schema.parse(next(path)),
    post: async (path, body) => {
      changes.push(['POST', path, body]);
    },
    create: async <T>(path: string, body: unknown, schema: z.ZodType<T>) => {
      changes.push(['CREATE', path, body]);
      return schema.parse(next(`+${path}`));
    },
    patch: async (path, body) => {
      changes.push(['PATCH', path, body]);
    },
    remove: async (path) => {
      changes.push(['DELETE', path]);
    },
  };
  return { asc, changes };
}
