import type { HlsMasterDeclaration, ItemId } from '@kromatv/client/media';
import { decodableVideoCodecs, type EngineDecision, playsToSixSpeakers } from '@kromatv/core';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';

/** One stream of a title: where it starts, its sound and what plays it. */
export interface StreamChoice {
  itemId: ItemId;
  decision: EngineDecision;
  throughShaka: boolean;
  anchor: number;
  audioIndex: number;
}

/** Where a stream is asked for: the beginning of the film with its playlist, for
 * a player that can take it, and the master alone. */
export interface StreamUrls {
  beginning: string | null;
  /** The beginning again, for a film nobody has pressed Play on yet. */
  ahead: string | null;
  master: string;
}

type Media = WebRuntime['client']['media'];

/** Where `choice` is asked for. */
export function streamUrls(media: Media, choice: StreamChoice): StreamUrls {
  const { itemId, decision, throughShaka, anchor, audioIndex } = choice;
  const declared = {
    videoCodecs: decodableVideoCodecs(),
    sixSpeakers: decision.aacMaster && playsToSixSpeakers(),
    maxFrame: decision.maxFrame,
  };
  const master = media.hlsMasterUrl(itemId, decision.aacMaster, anchor, audioIndex, declared);
  if (!throughShaka) {
    return { master, beginning: null, ahead: null };
  }
  const beginning = (declaration: HlsMasterDeclaration) =>
    media.hlsBeginningUrl(itemId, decision.aacMaster, anchor, audioIndex, declaration);
  return {
    master,
    beginning: beginning(declared),
    ahead: beginning({ ...declared, ahead: true }),
  };
}
