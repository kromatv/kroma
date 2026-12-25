/** The module `id` as the official registry lists it, with `words` on top. */
export const storeRow = (id: string, words: Record<string, unknown> = {}) => ({
  id,
  name: 'Remote access',
  version: '1.0.0',
  description: 'Public HTTPS access',
  library: false,
  dependencies: {},
  optionalDependencies: {},
  contributes: [],
  consumes: [],
  size: 2048,
  updateAvailable: false,
  compatible: true,
  source: 'Official',
  official: true,
  ...words,
});
