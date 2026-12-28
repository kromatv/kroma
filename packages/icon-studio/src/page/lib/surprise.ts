import { GROUNDS } from '../../design/grounds';
import type { IconDesign } from '../../design/icon-design';
import { inkOn } from '../../design/ink-on';
import { withGlyph } from '../../design/with-glyph';
import { STARTERS } from '../../library/starters';
import { type TablerIcons, tablerDrawing } from '../../library/tabler';

/** A number from 0 up to 1, as `Math.random` gives. */
export type Chance = () => number;

const oneOf = <T>([first, ...others]: readonly [T, ...T[]], chance: Chance): T =>
  others[Math.floor(chance() * (others.length + 1)) - 1] ?? first;

/** Another ground, another icon and another finish, in the same place. */
export function surprise(design: IconDesign, icons: TablerIcons, chance: Chance): IconDesign {
  const { ground } = oneOf(GROUNDS, chance);
  const drawing = tablerDrawing(icons, oneOf(STARTERS, chance));
  const drawn = drawing ? withGlyph(design, drawing) : design;
  return {
    ...drawn,
    ground,
    ink: inkOn(ground),
    shadow: Math.round(chance() * 10) / 20,
    gloss: Math.round(chance() * 10) / 20,
    grain: chance() < 0.3 ? 0.5 : 0,
  };
}
