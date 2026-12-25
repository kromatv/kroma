const KEPT_MS = 60_000;

/** Film on its way. */
interface Coming {
  uri: string;
  /** Settles once it is time to ask for the piece after it. */
  nearlyIn: Promise<void>;
}

/** A piece of a film on its way. */
export interface Piece extends Coming {
  giveUp: () => void;
}

/** Brings the pieces of a film in the order they are listed in. The one after the
 * piece a player asked for is asked for ahead, in time to begin as that one ends,
 * so that the line never rests between them and no two of them share it. */
export class FilmLine<T extends Piece> {
  readonly #bring: (uri: string) => T;
  #names: readonly string[] = [];
  #ahead: T | null = null;
  #last: string | null = null;

  constructor(bring: (uri: string) => T) {
    this.#bring = bring;
  }

  /** Says what the film is made of, each time its list has grown. */
  listed(names: readonly string[]): void {
    this.#names = names;
    this.#goOn();
  }

  /** The piece at `uri`, for a player that needs it now. */
  take(uri: string): T {
    if (this.#placeOf(uri) < 0) {
      return this.#bring(uri);
    }
    this.#last = null;
    const piece = this.#takeAhead(uri) ?? this.#bring(uri);
    this.follow(piece);
    return piece;
  }

  /** Has the piece after `uri` come right after it. */
  follow({ uri, nearlyIn }: Coming): void {
    nearlyIn.then(
      () => {
        this.#last = uri;
        this.#goOn();
      },
      () => undefined,
    );
  }

  #takeAhead(uri: string): T | null {
    const ahead = this.#ahead;
    this.#ahead = null;
    if (ahead?.uri === uri) {
      return ahead;
    }
    ahead?.giveUp();
    return null;
  }

  #goOn(): void {
    const next = this.#last && this.#after(this.#last);
    if (!next || this.#ahead) {
      return;
    }
    const ahead = this.#bring(next);
    this.#ahead = ahead;
    this.#last = null;
    setTimeout(() => this.#forget(ahead), KEPT_MS);
  }

  #forget(ahead: T): void {
    if (this.#ahead === ahead) {
      this.#ahead = null;
      ahead.giveUp();
    }
  }

  #after(uri: string): string | null {
    const place = this.#placeOf(uri);
    const next = place < 0 ? undefined : this.#names[place + 1];
    return next === undefined ? null : new URL(next, uri).href;
  }

  #placeOf(uri: string): number {
    return this.#names.findIndex((name) => fileOf(name) === fileOf(uri));
  }
}

const fileOf = (uri: string) => uri.split('?', 1)[0]?.split('/').at(-1);
