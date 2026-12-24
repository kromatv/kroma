import { createContext } from 'react';
import type { SharedValue } from 'react-native-reanimated';

/** How far the page under a bar has scrolled from its start. */
export const ScrolledContext = createContext<SharedValue<number> | null>(null);
