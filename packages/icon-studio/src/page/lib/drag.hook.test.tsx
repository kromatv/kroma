import { Box } from '@kromatv/ui/kit';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { drag, render } from '../studio-page.fixture';
import { useDrag } from './drag.hook';

function Dragged(props: Readonly<Parameters<typeof useDrag>[0]>) {
  return <Box {...useDrag(props)} role="presentation" />;
}

it('says where a drag begins, how far it goes and when it ends', () => {
  const heard = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn() };
  render(<Dragged {...heard} />);

  drag(screen.getByRole('presentation'), [30, -20], { x: 12, y: 8 });

  expect(heard.onStart.mock.calls).toEqual([[{ startX: 12, startY: 8, dx: 0, dy: 0 }]]);
  expect(heard.onMove).toHaveBeenLastCalledWith({ startX: 12, startY: 8, dx: 30, dy: -20 });
  expect(heard.onEnd).toHaveBeenCalledTimes(1);
});

it('is not given up to a list that would scroll under it', () => {
  const heard = { onMove: vi.fn(), onEnd: vi.fn() };
  render(<Dragged {...heard} />);
  const view = screen.getByRole('presentation');

  fireEvent.mouseDown(view, { clientX: 0, clientY: 0, buttons: 1 });
  fireEvent.scroll(document.body);
  fireEvent.mouseMove(document.body, { clientX: 5, clientY: 5, buttons: 1 });

  expect(heard.onEnd).not.toHaveBeenCalled();
  expect(heard.onMove).toHaveBeenLastCalledWith({ startX: 0, startY: 0, dx: 5, dy: 5 });
});

it('asks its view for nothing but the move', () => {
  const onMove = vi.fn();
  render(<Dragged onMove={onMove} />);

  drag(screen.getByRole('presentation'), [5, 5]);

  expect(onMove).toHaveBeenCalled();
});
