import { vi } from 'vitest';

/** A network that gives `answers` in turn, and fails a request past the last one. */
export const replies = (...answers: Response[]) =>
  vi.fn(async (_url: string, _init: RequestInit) => {
    const answer = answers.shift();
    if (!answer) {
      throw new Error('no more replies');
    }
    return answer;
  });
