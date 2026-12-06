import type { SubCapabilities } from '@kromatv/client/subtitles';

/** What an account may do with the subtitle tracks generated for every viewer. */
export interface SubtitleRights {
  canCreate: boolean;
  canDelete: boolean;
}

/** The rights `caps` grants, none while the server has not said. */
export function subtitleRights(caps: SubCapabilities | null): SubtitleRights {
  return {
    canCreate: Boolean(caps?.transcribe || caps?.translate),
    canDelete: Boolean(caps?.delete),
  };
}
