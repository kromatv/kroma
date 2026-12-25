// For Apple TV: its remote's microphone only dictates into a system `UISearchController`. The
// results stay ours, drawn as children.

import { type ComponentType, createContext, type ReactNode, useContext } from 'react';
import { whenAvailable } from '#tv/shared/search/when-available';

export interface SearchShellProps {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  children: (area: { width: number; height: number }) => ReactNode;
}

export interface SearchShell {
  available: () => boolean;
  Shell: ComponentType<SearchShellProps>;
}

const Context = createContext<SearchShell | null>(null);
export const SearchShellProvider = Context.Provider;

/** Read the capability injected by this app root. */
export function useSearchShell(): SearchShell | null {
  return whenAvailable(useContext(Context));
}
