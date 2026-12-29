import { expect, it, vi } from 'vitest';
import { i18n } from './i18n';
import { perVersion } from './per-version';

it('is made once, and again once more texts arrive', () => {
  const version = vi.spyOn(i18n, 'version').mockReturnValue(1);
  const build = vi.fn(() => ({}));
  const read = perVersion(build);
  const [first, again] = [read(), read()];

  version.mockReturnValue(2);
  const later = read();

  expect(again).toBe(first);
  expect(later).not.toBe(first);
  expect(build).toHaveBeenCalledTimes(2);
});
