type Compute<T> = (source: string, id: string) => T;

/** `compute`, run once for a module while its source stays the same: a build
 *  that reads a module for the browser and again for the server works on it once.
 *  Only for an answer the module's own source decides. */
export function oncePerSource<T>(compute: Compute<T>): Compute<T> {
  const answers = new Map<string, { source: string; answer: T }>();
  return (source, id) => {
    const known = answers.get(id);
    if (known?.source === source) {
      return known.answer;
    }
    const answer = compute(source, id);
    answers.set(id, { source, answer });
    return answer;
  };
}
