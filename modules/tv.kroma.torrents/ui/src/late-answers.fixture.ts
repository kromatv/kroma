import { act } from '@testing-library/react';

interface Waiting<T> {
  resolve: (value: T) => void;
  reject: (error: Error) => void;
}

/** Answers that come when a test says so: each call to `ask` waits, and `land`
 *  or `fail` settles the one asked in place `at`, counted from 0. */
export function lateAnswers<T>() {
  const waiting: Waiting<T>[] = [];
  const ask = () => new Promise<T>((resolve, reject) => waiting.push({ resolve, reject }));
  const land = (at: number, value: T) => act(() => Promise.resolve(waiting[at]?.resolve(value)));
  const fail = (at: number, error: Error) => act(() => Promise.resolve(waiting[at]?.reject(error)));
  return { ask, land, fail };
}
