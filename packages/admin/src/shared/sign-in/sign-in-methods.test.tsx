import { createInputTestHost, press, windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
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

describe('what moves a sign-in method', () => {
  it('is two arrows where there is room, the one that leads nowhere off', () => {
    const onMove = vi.fn();
    windowWidth(1200);

    moveButtons(onMove);
    press('Move Passkeys down');
    press('Move Passkeys up');

    expect(onMove.mock.calls).toEqual([[-1]]);
  });

  it('is one menu on a phone', () => {
    const onMove = vi.fn();
    windowWidth(390);

    moveButtons(onMove);
    expect(screen.queryByLabelText('Move Passkeys up')).toBeNull();
    press('More actions');
    press('Move Passkeys up', 'menuitem');

    expect(onMove).toHaveBeenCalledWith(-1);
  });
});
