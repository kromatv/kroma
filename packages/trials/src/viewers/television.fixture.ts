import type { ScreenRow } from '@kromatv/client/diagnostics';
import type { RemoteKey, Television } from '../apps/app';
import type { Owner } from '../server/owner';

type Page = readonly (readonly string[])[];

const MOVES: Partial<Record<RemoteKey, readonly [number, number]>> = {
  Up: [-1, 0],
  Down: [1, 0],
  Left: [0, -1],
  Right: [0, 1],
};

/** A television whose pages are written by hand, as rows of buttons. A button leads to the page of
 * its name, and Back leads to `Home`. */
export class FakeTelevision implements Television {
  readonly name = 'Fake TV';
  readonly done: string[] = [];
  private at: readonly [number, number] | undefined = [0, 0];

  constructor(
    private readonly pages: Readonly<Record<string, Page>>,
    private page = 'Home',
  ) {}

  /** Takes the frame off the screen, as when a page is still being drawn. */
  loseFrame(): void {
    this.at = undefined;
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    for (const key of keys) {
      this.done.push(key);
      this.pressOne(key);
    }
  }

  /** The owner of a house where this television is the only screen. */
  owner(): Owner {
    return {
      ask: async (path, schema) =>
        schema.parse(
          path.endsWith('/screens')
            ? { screens: [{ id: 'fake-television', name: 'Fake TV', platform: 'tv' }] }
            : { fibers: 1, truncated: false, rows: this.rows() },
        ),
      tell: async () => undefined,
    };
  }

  async open(): Promise<void> {}
  async reopen(): Promise<void> {}
  async picture(): Promise<void> {}
  async trouble(): Promise<string[]> {
    return [];
  }
  async close(): Promise<void> {}

  private pressOne(key: RemoteKey): void {
    if (key === 'Back') {
      this.turnTo('Home');
    } else if (key === 'Enter') {
      this.turnTo(this.held());
    } else {
      this.move(...(MOVES[key] ?? [0, 0]));
    }
  }

  private held(): string {
    const [row, column] = this.at ?? [0, 0];
    return this.pages[this.page]?.[row]?.[column] ?? '';
  }

  private turnTo(page: string): void {
    if (this.pages[page] !== undefined) {
      this.page = page;
      this.at = [0, 0];
    }
  }

  private move(down: number, across: number): void {
    const [row, column] = this.at ?? [0, 0];
    const to = this.pages[this.page]?.[row + down];
    if (to !== undefined) {
      this.at = [row + down, Math.min(column + across, to.length - 1)];
    }
  }

  private rows(): ScreenRow[] {
    return (this.pages[this.page] ?? []).flatMap((labels, y) =>
      labels.flatMap((label, x): ScreenRow[] => {
        const box = { x: x * 200, y: y * 200, width: 150, height: 60 };
        const focused = this.at?.[0] === y && this.at[1] === x;
        return [
          { name: 'Focusable', depth: 0, box, props: { label }, focused },
          { name: 'Text', depth: 1, box, props: { children: label } },
        ];
      }),
    );
  }
}
