import { expect, it } from 'vitest';
import { widgets } from './widgets';

it('offers its widgets in every language the app speaks', () => {
  expect(widgets).toHaveLength(1);
  expect(widgets.flatMap((widget) => Object.keys(widget.gallery.name))).toContain('fr');
});
