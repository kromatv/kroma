// A shell registers a microphone only if its television has one. Apple TV gives apps none, and
// dictates through `app/searchShell`.

import { type ComponentType, createContext, useContext } from 'react';
import { whenAvailable } from '#tv/shared/search/when-available';

export interface VoiceSessionProps {
  onText: (text: string) => void;
  onDone: () => void;
  locale: string;
}

export interface VoiceSearchBackend {
  available: () => boolean;
  Session: ComponentType<VoiceSessionProps>;
}

const Context = createContext<VoiceSearchBackend | null>(null);
export const VoiceSearchProvider = Context.Provider;

/** Read the capability injected by this app root. */
export function useVoiceSearchBackend(): VoiceSearchBackend | null {
  return whenAvailable(useContext(Context));
}
