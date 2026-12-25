/** A dev server whose module graph holds `id` alone, with what it was told to invalidate. */
export function devServer(id: string) {
  const invalidated: unknown[] = [];
  const held = { id };
  return {
    invalidated,
    moduleGraph: {
      getModuleById: (asked: string) => (asked === id ? held : undefined),
      invalidateModule: (found: unknown) => invalidated.push(found),
    },
  };
}
