import { compareRaw, floorOf, type Manifest, uiProblems } from '@kromatv/registry';

/** The first server whose web client reads a module's slots as `ui` declares
 *  them: one before it reads only the list a bundle used to hand it. */
export const UI_SERVER_FLOOR = '0.1.40';

function floorProblem(manifest: Manifest): string | null {
  const range = manifest.engines?.server;
  const floor = range ? floorOf(range) : null;
  if (floor !== null && compareRaw(floor, UI_SERVER_FLOOR) >= 0) {
    return null;
  }
  return `${manifest.id}: declares ui, whose slots a server before ${UI_SERVER_FLOOR} cannot draw: set engines.server to ">=${UI_SERVER_FLOOR}"`;
}

/** What a module's `ui` gets wrong: a slot the core does not open, a panel
 *  slot filled twice, an id used twice, and a server floor too low to draw it. */
export function uiCheckProblems(manifest: Manifest): string[] {
  if (!manifest.ui) {
    return [];
  }
  const problems = uiProblems(manifest.ui).map((problem) => `${manifest.id}: ${problem}`);
  const floor = floorProblem(manifest);
  return floor === null ? problems : [...problems, floor];
}
