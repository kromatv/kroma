// Read by the `storyCode` plugin of @kromatv/bundler, so a list needs no story to run.

/** What the build read out of one story file: the `name` and `group` a
 * workbench lists it by and the `aka` it searches - unlike its level, no path
 * spells them. */
interface StoryCode {
  name?: string;
  group?: string;
  aka?: readonly string[];
}

/** Every story file's identity, keyed by repository-relative path. */
type StoryCodes = Readonly<Record<string, StoryCode>>;

/** The entry for a file a bundler discovered. Vite globs a story as
 * `../../packages/ui/src/…` and Metro as something else again, so the map is
 * asked for each of the path's suffixes until one of them is the repository's
 * own spelling. */
function codeAt(codes: StoryCodes, path: string): StoryCode | undefined {
  let at = 0;
  for (;;) {
    const hit = codes[path.slice(at)];
    if (hit) {
      return hit;
    }
    const next = path.indexOf('/', at);
    if (next === -1) {
      return undefined;
    }
    at = next + 1;
  }
}

export type { StoryCode, StoryCodes };
export { codeAt };
