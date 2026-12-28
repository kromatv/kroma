import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext } from 'react';
import type { Studio } from './studio.hook';

export const StudioContext = createContext<Studio | null>(null);

/** The icon being drawn, for every part of the page. */
export const useIcon = (): Studio =>
  useRequiredContext(StudioContext, 'a part of the studio is outside its page');
