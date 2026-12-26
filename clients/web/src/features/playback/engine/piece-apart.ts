import type { Piece } from '#web/features/playback/engine/film-line';
import { fetchApart } from '#web/shared/lib/connection/apart';

const TOLD_EVERY_MS = 100;

type Headers = Record<string, string>;

/** Who is told of a piece while it comes. */
export interface Listener {
  onHeaders: (headers: Headers) => void;
  onProgress: (ms: number, bytes: number, left: number) => void;
}

/** What the server answered with. */
export interface Answer {
  uri: string;
  data: ArrayBuffer;
  status: number;
  headers: Headers;
}

/** A piece of a film asked for with `fetchApart`, whether or not anybody listens
 * yet: who comes later is told of what is in by then at once. */
export class PieceApart implements Piece {
  #arrive: (answer: Promise<Answer>) => void = () => {};
  #settle = () => {};
  readonly answer = new Promise<Answer>((resolve) => {
    this.#arrive = resolve;
  });
  readonly nearlyIn = new Promise<void>((resolve) => {
    this.#settle = resolve;
  });
  readonly #asking = new AbortController();
  readonly #askedAt = performance.now();
  readonly #untold = { since: this.#askedAt, bytes: 0 };
  #answeredAt = this.#askedAt;
  #headers: Headers | null = null;
  #taken = 0;
  #left = Infinity;
  #listener: Listener | null = null;

  private constructor(readonly uri: string) {}

  static ask(uri: string): PieceApart {
    const piece = new PieceApart(uri);
    piece.#arrive(piece.#downloaded());
    piece.answer.then(piece.#settle, () => undefined);
    return piece;
  }

  get isGivenUp(): boolean {
    return this.#asking.signal.aborted;
  }

  giveUp(): void {
    this.#asking.abort();
  }

  tell(listener: Listener): void {
    this.#listener = listener;
    if (this.#headers) {
      listener.onHeaders(this.#headers);
      this.#tellProgress();
    }
  }

  async #downloaded(): Promise<Answer> {
    const { signal } = this.#asking;
    const response = await fetchApart(this.uri, { signal });
    if (!(response.ok && response.body)) {
      throw new Error(`the server answered ${response.status}`);
    }
    const headers = Object.fromEntries(response.headers);
    this.#answered(headers);
    const body = response.body.pipeThrough(this.#counted());
    const data = await new Response(body).arrayBuffer();
    return { uri: response.url, data, status: response.status, headers };
  }

  #answered(headers: Headers): void {
    this.#headers = headers;
    this.#answeredAt = performance.now();
    this.#left = Number(headers['content-length']) || Infinity;
    this.#listener?.onHeaders(headers);
  }

  #counted() {
    return new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform: (chunk, onward) => {
        onward.enqueue(chunk);
        this.#took(chunk.length);
      },
      flush: () => this.#tellProgress(),
    });
  }

  #took(bytes: number): void {
    this.#taken += bytes;
    this.#left -= bytes;
    this.#untold.bytes += bytes;
    const now = performance.now();
    if (now - this.#untold.since > TOLD_EVERY_MS) {
      this.#tellProgress();
    }
    const missing = (this.#left / this.#taken) * (now - this.#answeredAt);
    if (missing <= this.#answeredAt - this.#askedAt) {
      this.#settle();
    }
  }

  #tellProgress(): void {
    if (this.#listener) {
      const { since, bytes } = this.#untold;
      const now = performance.now();
      this.#listener.onProgress(now - since, bytes, Number.isFinite(this.#left) ? this.#left : 0);
      this.#untold.since = now;
      this.#untold.bytes = 0;
    }
  }
}
