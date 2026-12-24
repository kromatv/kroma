/** The card of one film of a section, as the server sends it. */
export const bandMovie = (id: string) => ({
  type: 'movie',
  item: {
    id,
    title: id,
    kind: 'movie',
    year: 2010,
    durationMs: 6_000_000,
    video: null,
    library: 'l1',
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
  },
});
