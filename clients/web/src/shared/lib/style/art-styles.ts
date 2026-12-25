import { DEFAULT_STYLE_SCOPE, type StyleScope, sharedStyle } from '@kromatv/ui/kit';

/** A two-stop wash from its colours, registered once per pair and angle. */
export function wash(
  c1: string,
  c2: string,
  angle = 158,
  scope: StyleScope = DEFAULT_STYLE_SCOPE,
): object {
  return sharedStyle(
    `wash:${angle}:${c1}:${c2}`,
    {
      backgroundImage: `linear-gradient(${angle}deg, ${c1}, ${c2})`,
    },
    scope,
  );
}
