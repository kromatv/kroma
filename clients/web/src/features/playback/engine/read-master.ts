import type { FilmBeginning } from '@kromatv/core';

const MANIFEST = 0;

/** A playlist the server has already answered with, and the film that came with
 * it where it did. */
export type ReadMaster = Pick<FilmBeginning, 'from' | 'text'> & Partial<FilmBeginning>;

type Filter<T> = (type: number, message: T) => void | Promise<void>;

/** The slice of Shaka's networking engine `answerFrom` works through. */
export interface ShakaNetworking {
  registerRequestFilter(filter: Filter<{ uris: [string, ...string[]] }>): void;
  registerResponseFilter(filter: Filter<{ uri: string }>): void;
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
  const answers = playlistOnce(master);
  network.registerRequestFilter(async (type, request) => {
    const [uri] = request.uris;
    const file = answers(type, uri) ?? (await master.take?.(uri));
    if (file) {
      request.uris = [kept.addressOf(file, uri)];
    }
  });
  network.registerResponseFilter((_type, response) => {
    response.uri = kept.release(response.uri);
  });
}

function playlistOnce({ from, text }: ReadMaster) {
  let given = false;
  return (type: number, uri: string): Blob | null => {
    if (given || type !== MANIFEST || uri !== from) {
      return null;
    }
    given = true;
    return new Blob([text]);
  };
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
