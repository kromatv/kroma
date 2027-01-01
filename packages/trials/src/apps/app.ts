/** An app under trial: a real package on a device that is simulated, emulated or this computer. */
export interface TrialApp {
  /** How a person calls it, such as `Samsung TV`. */
  readonly name: string;
  /** Whether its device is an emulated one, too slow for a film to keep up with the clock. */
  readonly isSlow?: boolean;
  /** Whether it plays every film by itself, and asks the server for a smaller picture alone. */
  readonly isComputer?: boolean;
  /** Whether its simulated player freezes at a jump in a film ffmpeg is still making, as no real
   * device does. */
  readonly freezesAtJumps?: boolean;
  /** Starts it as it is the first time on a new device. */
  open(): Promise<void>;
  /** Closes it and starts it again, with everything it kept. */
  reopen(): Promise<void>;
  /** Starts the released version on a new device, has `goAround` go around in it, then puts the version
   * under trial over it and starts that one. Absent when the released one cannot be opened. */
  update?(goAround: () => Promise<void>): Promise<void>;
  /** Makes its window smaller and moves it, or gives it the whole screen again. Absent where an app
   * has the whole screen always. */
  shape?(window: WindowShape): Promise<void>;
  /** Saves what is on screen as a PNG. */
  picture(file: string): Promise<void>;
  /** Why the picture of a film stays black on this computer though the app is well, when it does. */
  filmUnseen?(): string | undefined;
  /** The crashes and errors its log holds, empty when all went well. */
  trouble(): Promise<string[]>;
  close(): Promise<void>;
}

/** How large the window of an app is. */
export type WindowShape = 'smaller' | 'whole';

/** The package of an app under trial, and the one people have today. */
export interface Versions {
  readonly now: string;
  readonly released?: string;
}

export type RemoteKey = 'Up' | 'Down' | 'Left' | 'Right' | 'Enter' | 'Back' | 'PlayPause';

/** What a person does with a television beside pressing the keys of its remote. */
export interface MoreHands {
  /** Keeps a key down for `ms`. */
  hold(key: RemoteKey, ms: number): Promise<void>;
  /** Goes to the television's own home, then back to the app, which kept running. */
  leaveAndReturn(): Promise<void>;
  /** Types on a keyboard plugged in the television, or on the one it draws itself. */
  type(text: string): Promise<void>;
}

/** An app moved around with a remote, or with the arrows of a keyboard. */
export interface Television extends TrialApp {
  press(...keys: readonly RemoteKey[]): Promise<void>;
  /** Says yes to what the television itself asks over the app, which waits meanwhile. Absent where it
   * asks nothing. */
  agree?(): Promise<void>;
  /** Types on a real keyboard. Absent on a television, which draws its own, and on a version whose
   * own keyboard is the only one that works. */
  type?(text: string): Promise<void>;
  /** Types on the search page, just opened. Absent where KROMA draws the letters itself. */
  search?(letters: string): Promise<void>;
  /** What else a person does with a television. Absent where nothing can do it in their place. */
  readonly more?: MoreHands;
}
