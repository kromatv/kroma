import type { NodeHandle } from '@kromatv/ui/kit';
import { createContext, type RefObject } from 'react';

type Place = RefObject<NodeHandle | null>;

/** The sections in the top bar, for a screen that sends the focus back up to them. */
export const TopBarCtx = createContext<Place>({ current: null });

/** Everything the screen around holds. */
export const PageCtx = createContext<Place>({ current: null });
