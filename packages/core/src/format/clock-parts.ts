const CLOCK = /([\d٠-٩]+.[\d٠-٩]+)/;

/** A piece of a written time of day: its figures, or what the language says before or after them. */
export interface ClockPart {
  text: string;
  figures: boolean;
}

/** The {@link ClockPart}s of a time: `10:38 PM` is `10:38` then `PM`, `22h38` is all figures. */
export const clockParts = (time: string): ClockPart[] =>
  time
    .split(CLOCK)
    .map((text) => ({ text: text.trim(), figures: CLOCK.test(text) }))
    .filter(({ text }) => text);
