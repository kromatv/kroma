import type { TrialApp } from '../apps/app';
import type { Place, Thing } from '../apps/phone';
import type { Owner } from '../server/owner';
import type { TrialServer } from '../server/server';

/** The pages every app has in its menu. */
export type MenuPage = 'Home' | 'Movies' | 'Series' | 'Genres' | 'My list' | 'Search';

/** The server of a trial and the account that owns it. */
export interface House {
  readonly server: TrialServer;
  readonly owner: Owner;
}

/** What a screen holds, and where. */
export interface Layout {
  readonly screen: Place;
  readonly things: readonly Thing[];
}

/** The pages of the administration, by their address, and the way to one. */
export interface Administration {
  readonly pages: () => Promise<readonly string[]>;
  readonly open: (page: string) => Promise<void>;
}

/** A person in front of an app: what they read, and what they press to get somewhere. The checks
 * say what to do, and a viewer knows how it is done with a remote, a finger or a mouse. */
export interface Viewer {
  readonly app: TrialApp;
  readonly house: House;
  /** Waits for the first screen of an app never opened before. */
  readonly arrive: () => Promise<void>;
  readonly signIn: () => Promise<void>;
  /** Tries to sign in with a password that is wrong, and gives what the app answers.
   * Absent where no password is typed. */
  readonly signInWrong?: () => Promise<string>;
  /** Every text on screen, in reading order. */
  readonly texts: () => Promise<string[]>;
  /** Waits until a text or a button on screen matches, and gives it whole. */
  readonly see: (words: RegExp, longestMs?: number) => Promise<string>;
  /** Presses the button, the link or the row on screen whose name matches. */
  readonly choose: (name: RegExp) => Promise<void>;
  readonly back: () => Promise<void>;
  /** Shows the episodes of a season, on the page of a series. */
  readonly season: (number: number) => Promise<void>;
  /** Puts the title whose page is open on My list. */
  readonly keep: () => Promise<void>;
  /** Goes to a page of the menu, whatever is open. */
  readonly open: (page: MenuPage) => Promise<void>;
  /** Types in the search page, open already. */
  readonly search: (letters: string) => Promise<void>;
  /** Changes the language of the app to the one whose name matches, whatever it speaks now. */
  readonly speak: (language: RegExp) => Promise<void>;
  /** Opens the page that says which version the app is, and gives it. */
  readonly version: () => Promise<string>;
  /** Presses a control of the player, which may be hidden. */
  readonly control: (name: RegExp, times?: number) => Promise<void>;
  /** Chooses the sound or the subtitles of the film whose name matches, in the player. */
  readonly track: (kind: 'sound' | 'subtitles', name: RegExp) => Promise<void>;
  /** What is on screen with its place, and the screen itself. Absent on a television. */
  readonly layout?: () => Promise<Layout>;
  /** Absent where the app has no administration. */
  readonly administration?: Administration;
  /** Opens the page of the films kept on the device. Absent where none can be. */
  readonly openDownloads?: () => Promise<void>;
  /** Whether the player is open. */
  readonly watching: () => Promise<boolean>;
}
