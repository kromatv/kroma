const MANIFEST = 0;

/** A master the server has already answered with. */
export interface ReadMaster {
  /** What was asked for. */
  url: string;
  /** Where the answer came from, once redirected: what its entries are relative to. */
  from: string;
  text: string;
}

type Filter<T> = (type: number, message: T) => void;

/** The slice of Shaka's networking engine `answerFrom` works through. */
export interface ShakaNetworking {
  registerRequestFilter(filter: Filter<{ uris: string[] }>): void;
  registerResponseFilter(filter: Filter<{ uri: string }>): void;
  unregisterRequestFilter(filter: Filter<{ uris: string[] }>): void;
  unregisterResponseFilter(filter: Filter<{ uri: string }>): void;
}

interface ShakaNetworked {
  getNetworkingEngine(): ShakaNetworking | null;
}

/** Answers Shaka's first request for `master` with what the server has already
 * said, which spares the start a journey to the server and back. */
export function answerFrom(player: ShakaNetworked, master: ReadMaster): void {
  const network = player.getNetworkingEngine();
  if (!network) {
    return;
  }
  const local = `data:application/vnd.apple.mpegurl,${encodeURIComponent(master.text)}`;
  const divert: Filter<{ uris: string[] }> = (type, request) => {
    network.unregisterRequestFilter(divert);
    if (type === MANIFEST && request.uris[0] === master.url) {
      request.uris = [local];
      network.registerResponseFilter(rename);
    }
  };
  const rename: Filter<{ uri: string }> = (_type, response) => {
    if (response.uri === local) {
      network.unregisterResponseFilter(rename);
      response.uri = master.from;
    }
  };
  network.registerRequestFilter(divert);
}
