import { expect, it } from 'vitest';
import { STARTERS } from './starters';
import { tablerDrawing } from './tabler';
import { tablerFromPackage } from './tabler-files';

it('names only icons Tabler has', () => {
  const icons = tablerFromPackage();

  const missing = STARTERS.filter((name) => tablerDrawing(icons, name) === null);

  expect(missing).toEqual([]);
});
