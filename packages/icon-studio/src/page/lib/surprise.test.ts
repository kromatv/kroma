import { expect, it } from 'vitest';
import { GROUNDS } from '../../design/grounds';
import { designOf } from '../../design/icon-design.fixture';
import { STARTERS } from '../../library/starters';
import { surprise } from './surprise';

const [first = ''] = STARTERS;
const icons = { outline: { [first]: 'M1 1' }, filled: {}, words: {} };

it('draws another icon on another ground, in the same place', () => {
  const before = designOf({ x: 12, size: 0.7 });

  const after = surprise(before, icons, () => 0);

  expect(after).toMatchObject({
    x: 12,
    size: 0.7,
    ground: GROUNDS[0]?.ground,
    glyph: { name: `tabler:${first}` },
    shadow: 0,
    gloss: 0,
    grain: 0.5,
  });
});

it('keeps the icon there is when it cannot draw another', () => {
  const before = designOf();

  const after = surprise(before, icons, () => 0.99);

  expect(after.glyph).toBe(before.glyph);
  expect(after).toMatchObject({
    ground: GROUNDS.at(-1)?.ground,
    shadow: 0.5,
    gloss: 0.5,
    grain: 0,
  });
});
