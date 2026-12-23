import beamsDown from '#status/assets/beams-down.webp';
import beamsUnknown from '#status/assets/beams-unknown.webp';
import beamsWell from '#status/assets/beams-well.webp';
import kromieDown from '#status/assets/kromie-down.webp';
import kromieUnknown from '#status/assets/kromie-unknown.webp';
import kromieWell from '#status/assets/kromie-well.webp';
import type { Overall } from '#status/lib/picture';

interface Look {
  kromie: string;
  beams: string;
}

const UNKNOWN: Look = { kromie: kromieUnknown, beams: beamsUnknown };
const DOWN: Look = { kromie: kromieDown, beams: beamsDown };

/** Who stands at the top of the page, and in what light. */
export const LOOKS: Readonly<Record<Overall | 'looking', Look>> = {
  well: { kromie: kromieWell, beams: beamsWell },
  some: DOWN,
  all: DOWN,
  unknown: UNKNOWN,
  looking: UNKNOWN,
};
