import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { MoveButtons } from '#admin/shared/sign-in/sign-in-methods.component';

const { render } = createInputTestHost();

function moveButtons(onMove: (by: -1 | 1) => void) {
  render(
    <ConsoleStage>
      <MoveButtons name="Passkeys" first={false} last onMove={onMove} />
    </ConsoleStage>,
  );
}

function press(element: Element) {
  fireEvent.click(element);
}

describe('what moves a sign-in method', () => {
  it('is two arrows where there is room, the one that leads nowhere off', () => {
    const onMove = vi.fn();
    windowWidth(1200);

    moveButtons(onMove);
    press(screen.getByRole('button', { name: 'Move Passkeys down' }));
    press(screen.getByRole('button', { name: 'Move Passkeys up' }));

    expect(onMove.mock.calls).toEqual([[-1]]);
  });

  it('is one menu on a phone', () => {
    const onMove = vi.fn();
    windowWidth(390);

    moveButtons(onMove);
    expect(screen.queryByLabelText('Move Passkeys up')).toBeNull();
    press(screen.getByRole('button', { name: 'More actions' }));
    press(screen.getByRole('menuitem', { name: 'Move Passkeys up' }));

    expect(onMove).toHaveBeenCalledWith(-1);
  });
});
