import type { MoreHands, TrialApp } from '../apps/app';
import type { Phone, Place, Thing } from '../apps/phone';
import type { Owner } from '../server/owner';
import type { TrialServer } from '../server/server';
import type { Remote } from './remote';

/** The pages every app has in its menu. */
export type MenuPage = 'Home' | 'Movies' | 'Series' | 'Genres' | 'My list' | 'Search';

/** What a trial needs of its server. */
export type HouseServer = Pick<TrialServer, 'url' | 'port' | 'start' | 'stop' | 'update'>;

/** The server of a trial and the account that owns it. */
export interface House {
  readonly server: HouseServer;
  readonly owner: Owner;
}

/** What a screen holds, and where. */
export interface Layout {
  readonly screen: Place;
  readonly things: readonly Thing[];
}

/** The pages of the administration, by their address, and the way to one. */
export interface Administration {
  pages(): Promise<readonly string[]>;
  open(page: string): Promise<void>;
}

/** A move along the seek bar, in seconds of a film that lasts `of`. */
export interface Slide {
  readonly from: number;
  readonly to: number;
  readonly of: number;
}

/** Where a film should land: at a second of it, or so many seconds from where it was. */
export type Aim = { readonly to: number } | { readonly by: number };

/** The remote in a person's hand, and what else they do with their television. */
export interface Sofa {
  readonly remote: Remote;
  readonly more: MoreHands;
  /** Whether the television draws the letters of the search itself, in place of KROMA. */
  readonly drawsLetters: boolean;
}

/** A person in front of an app: what they read, and what they press to get somewhere. The checks
 * say what to do, and a viewer knows how it is done with a remote, a finger or a mouse. */
export interface Viewer {
  readonly app: TrialApp;
  readonly house: House;
  /** Waits for the first screen of an app never opened before. */
  arrive(): Promise<void>;
  signIn(): Promise<void>;
  /** Tries to sign in with a password that is wrong, and gives what the app answers.
   * Absent where no password is typed. */
  signInWrong?(): Promise<string>;
  /** Every text on screen, in reading order. */
  texts(): Promise<string[]>;
  /** Waits until a text or a button on screen matches, and gives it whole. */
  see(words: RegExp, longestMs?: number): Promise<string>;
  /** Waits for the home page of a released version, which may tell nothing of its screen. */
  seeOlderHome?(longestMs: number): Promise<string>;
  /** Presses the button, the link or the row on screen whose name matches. */
  choose(name: RegExp): Promise<void>;
  back(): Promise<void>;
  /** Shows the episodes of a season, on the page of a series. */
  season(number: number): Promise<void>;
  /** Puts the title whose page is open on My list. */
  keep(): Promise<void>;
  /** Goes to a page of the menu, whatever is open. */
  open(page: MenuPage): Promise<void>;
  /** Types in the search page, open already. */
  search(letters: string): Promise<void>;
  /** Changes the language of the app to the one whose name matches, whatever it speaks now. */
  speak(language: RegExp): Promise<void>;
  /** Opens the page that says which version the app is, and gives it. */
  version(): Promise<string>;
  /** Presses a control of the player, which may be hidden. */
  control(name: RegExp, times?: number): Promise<void>;
  /** Moves the film along its seek bar, and says where it should land. A remote goes some steps that
   * way. */
  slide(way: Slide): Promise<Aim>;
  /** Chooses the sound or the subtitles of the film whose name matches, in the player. */
  track(kind: 'sound' | 'subtitles', name: RegExp): Promise<void>;
  /** Chooses the setting of the player whose name matches `to`, in the row that matches `row`. */
  set(row: RegExp, to: RegExp): Promise<void>;
  /** What is on screen with its place, and the screen itself. Absent on a television. */
  layout?(): Promise<Layout>;
  /** What draws a finger across the screen and says where things are. Absent where nothing is
   * touched. */
  readonly finger?: Pick<Phone, 'drag' | 'things'>;
  /** Absent where the app has no administration. */
  readonly administration?: Administration;
  /** Opens the page of the films kept on the device. Absent where none can be. */
  openDownloads?(): Promise<void>;
  /** Whether the player is open. */
  watching(): Promise<boolean>;
  /** The second of the film the player says it is at. Absent where it can only be seen. */
  filmSecond?(): Promise<number | undefined>;
  /** Absent where there is no television, or nothing to hold its remote. */
  readonly sofa?: Sofa;
}
