import type { RefObject } from 'react';

/** Keeps a drag across `host` from pressing what it was let go over. No-op off the web. */
export function useDragGuard(_host: RefObject<unknown>): void {}
