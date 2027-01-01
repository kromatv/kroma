import type { Viewer } from './viewer';

const KEPT_MS = 5000;
const PANELS = { sound: /^Audio tracks?$/, subtitles: /^Subtitles$/ };

/** What a person does the same way on a television and in a browser. */
export abstract class SameWays implements Pick<Viewer, 'season' | 'keep' | 'track' | 'set'> {
  abstract choose(name: RegExp): Promise<void>;
  abstract see(words: RegExp, longestMs?: number): Promise<string>;
  abstract control(name: RegExp, times?: number): Promise<void>;
  abstract back(): Promise<void>;

  season(number: number): Promise<void> {
    return this.choose(new RegExp(`^Season ${number}\\b`));
  }

  async keep(): Promise<void> {
    await this.choose(/^Add to my list$/);
    await this.see(/^(In|Remove from) my list$/, KEPT_MS);
  }

  async track(kind: keyof typeof PANELS, name: RegExp): Promise<void> {
    await this.control(PANELS[kind]);
    await this.choose(name);
    await this.back();
  }

  async set(row: RegExp, to: RegExp): Promise<void> {
    await this.control(/^Settings$/);
    await this.choose(row);
    await this.choose(to);
    await this.back();
  }
}
