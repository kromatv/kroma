import { vi } from 'vitest';
import type { House } from './viewer';

/** A house whose server and owner only keep what they were asked. */
export function fakeHouse(answers: Readonly<Record<string, unknown>> = {}) {
  const asked: string[] = [];
  const update = vi.fn(async (goAround: () => Promise<void>) => goAround());
  const server = {
    url: 'http://localhost',
    port: 4040,
    update,
    start: async () => void asked.push('server starts'),
    stop: async () => void asked.push('server stops'),
  };
  const owner: House['owner'] = {
    ask: async (path, schema) => {
      asked.push(path);
      return schema.parse(answers[path]);
    },
    tell: async (path, question) => {
      asked.push(`${path} ${JSON.stringify(question?.body ?? null)}`);
    },
  };
  return { house: { server, owner }, asked };
}
