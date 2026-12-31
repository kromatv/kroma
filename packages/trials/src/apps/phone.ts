import type { TrialApp } from './app';

/** A rectangle of the screen, in the units a finger is put down in. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Something on a screen, by the name it gives to a screen reader. */
export interface Thing {
  readonly name: string;
  readonly place: Place;
}

/** An app used with a finger, on a phone or a tablet. */
export interface Phone extends TrialApp {
  /** Everything on screen, what is in front last. */
  readonly things: () => Promise<Thing[]>;
  readonly tap: (place: Place) => Promise<void>;
  /** Draws the page up by most of the screen. */
  readonly scroll: () => Promise<void>;
  /** Types in the field that is open. It may begin with backspaces and end with a new line. */
  readonly type: (text: string) => Promise<void>;
  readonly back: () => Promise<void>;
  /** Opens a link, as another app or a message would. */
  readonly follow: (link: string) => Promise<void>;
  /** The host the phone reaches this computer at. */
  readonly computer: string;
}
