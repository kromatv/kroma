import { expect, it } from 'vitest';
import { createControl } from '#ui/lib/control/control';
import { tagFieldControl } from './tag-field-control';

it('changes nothing for a name it holds already, nor for one it never held', () => {
  const { actions, state } = createControl(tagFieldControl, { defaultValue: ['Drama'] }, null);
  const before = state();

  actions.add('drama');
  actions.remove('Crime');

  expect(state()).toEqual(before);
});
