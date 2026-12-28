import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, expect, it } from 'vitest';
import { designOf } from '../../design/icon-design.fixture';
import { drag, measured, openStudio, press } from '../studio-page.fixture';

beforeAll(measured);

const parts = () => {
  const focus = screen.getByLabelText(/^The icon\. Drag it/);
  const [, canvas, frame] = focus.parentElement?.children ?? [];
  const [, , , lowerRight, turner] = frame?.children ?? [];
  if (!canvas || !lowerRight || !turner) {
    throw new Error('the stage lost a part');
  }
  return { focus, canvas, lowerRight, turner };
};

it('moves the glyph by as much as it is dragged, in one step to undo', async () => {
  const { design } = await openStudio({ design: designOf({ x: 0, y: 40 }) });

  drag(parts().canvas, [30, -20]);
  const dragged = await design();
  await press('Undo');

  expect(dragged).toMatchObject({ x: 60, y: 0 });
  expect(await design()).toMatchObject({ x: 0, y: 40 });
});

it('resizes it from a corner', async () => {
  const { design } = await openStudio({ design: designOf({ size: 0.5 }) });

  drag(parts().lowerRight, [32, 32]);

  expect(await design()).toMatchObject({ size: 0.75, x: 0, y: 0 });
});

it('turns it by its knob', async () => {
  const { design } = await openStudio({ design: designOf({ size: 0.5 }) });

  drag(parts().turner, [92, 92]);

  expect(await design()).toMatchObject({ turn: 90 });
});

it('moves it with the arrow keys, and with no other', async () => {
  const { design } = await openStudio({ design: designOf() });
  const { focus } = parts();

  for (const key of [
    'ArrowRight',
    'ArrowRight',
    'ArrowDown',
    'ArrowLeft',
    'ArrowUp',
    'ArrowUp',
    'a',
  ]) {
    fireEvent.keyDown(focus, { key });
  }

  expect(await design()).toMatchObject({ x: 4, y: -4 });
});
