import type { FilmBeginning } from '@kromatv/core';

const MANIFEST = 0;

/** A playlist the server has already answered with, and the film that came with
 * it where it did. */
export type ReadMaster = Pick<FilmBeginning, 'from' | 'text'> & Partial<FilmBeginning>;

type Filter<T> = (type: number, message: T) => void | Promise<void>;

/** The slice of Shaka's networking engine `answerFrom` works through. */
export interface ShakaNetworking {
  registerRequestFilter(filter: Filter<{ uris: string[] }>): void;
  registerResponseFilter(filter: Filter<{ uri: string }>): void;
  unregisterRequestFilter(filter: Filter<{ uris: string[] }>): void;
}

interface ShakaNetworked {
  getNetworkingEngine(): ShakaNetworking | null;
}

/** Answers Shaka's first request for the playlist, and for each file that came
 * with it, with what the server has already said, which spares the start as many
 * journeys to the server and back. */
export function answerFrom(player: ShakaNetworked, master: ReadMaster): void {
  const network = player.getNetworkingEngine();
  if (!network) {
    return;
  }
  const kept = keptHere();
  const divert: Filter<{ uris: string[] }> = (type, request) => {
    if (type === MANIFEST && request.uris[0] === master.from) {
      network.unregisterRequestFilter(divert);
      request.uris = [kept.addressOf(new Blob([master.text]), master.from)];
    }
  };
  network.registerRequestFilter(divert);
  network.registerRequestFilter(async (_type, request) => {
    const [uri = ''] = request.uris;
    const file = await master.take?.(uri);
    if (file) {
      request.uris = [kept.addressOf(file, uri)];
    }
  });
  network.registerResponseFilter((_type, response) => {
    response.uri = kept.release(response.uri);
  });
}

function keptHere() {
  const origins = new Map<string, string>();
  return {
    addressOf: (file: Blob, uri: string) => {
      const address = URL.createObjectURL(file);
      origins.set(address, uri);
      return address;
    },
    release: (address: string) => {
      const uri = origins.get(address);
      if (uri === undefined) {
        return address;
      }
      origins.delete(address);
      URL.revokeObjectURL(address);
      return uri;
    },
  };
}
