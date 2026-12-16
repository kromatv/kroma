import { type Context, useContext } from 'react';

function outsideProvider(message: string): never {
  throw new Error(message);
}

/** Reads a context whose provider must be above the caller; throws `message` when none is. */
export function useRequiredContext<T>(context: Context<T | null>, message: string): T {
  return useContext(context) ?? outsideProvider(message);
}
