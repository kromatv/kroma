import { fireEvent, render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ModalScrim } from './modal-scrim.component';

it('closes the panel on a press and leaves the focus where it was', () => {
  const onPress = vi.fn();
  const { container } = render(<ModalScrim onPress={onPress} />);
  const scrim = container.firstElementChild ?? document.body;

  const isLeftToTheBrowser = fireEvent.mouseDown(scrim);
  fireEvent.click(scrim);

  expect(isLeftToTheBrowser).toBe(false);
  expect(onPress).toHaveBeenCalledOnce();
});
