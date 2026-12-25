import { vi } from 'vitest';

/** A network that gives `answers` in turn, and fails a request past the last one. */
export const replies = (...answers: Response[]) =>
  vi.fn((_url: string, _init: RequestInit) => {
    const answer = answers.shift();
    return answer ? Promise.resolve(answer) : Promise.reject(new Error('no more replies'));
  });
