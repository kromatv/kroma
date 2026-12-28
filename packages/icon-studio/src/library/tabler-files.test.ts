import { expect, it } from 'vitest';
import { searchTabler, tablerDrawing } from './tabler';
import { tablerFromPackage } from './tabler-files';

it('reads every icon of the installed package', () => {
  const icons = tablerFromPackage();

  expect(Object.keys(icons.outline).length).toBeGreaterThan(5000);
  expect(Object.keys(icons.filled).length).toBeGreaterThan(1000);
  expect(icons.outline.bell).toMatch(/^M[^<>]+$/);
  expect(tablerDrawing(icons, 'bell-filled')?.body).toContain('fill="currentColor"');
  expect(searchTabler(icons, 'notification')).toContain('tabler:bell');
});
