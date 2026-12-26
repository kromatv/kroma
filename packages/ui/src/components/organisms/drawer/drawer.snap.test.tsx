import { fireEvent, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { press } from '#ui/remote-keys.fixture';
import { createInputTestHost } from '#ui/testing-input';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';

import { Drawer } from './drawer.component';
import { nextSnap } from './drawer-snap';

const { render } = createInputTestHost();

const POINTS = [320, 640];

function Snapping({
  points = POINTS,
  onSnapPointChange,
}: Readonly<{ points?: readonly number[]; onSnapPointChange?: (next: number) => void }>) {
  return (
    <Drawer.Root
      open
      side="bottom"
      onClose={() => {}}
      title="Snap points"
      snapPoints={points}
      onSnapPointChange={onSnapPointChange}
    >
      <Drawer.Header>
        <Drawer.Handle />
        <Text>Snap points</Text>
      </Drawer.Header>
    </Drawer.Root>
  );
}

describe('the next snap point', () => {
  it('is the next height up', () => {
    expect(nextSnap(POINTS, 320)).toBe(640);
  });

  it('is the first again after the last', () => {
    expect(nextSnap(POINTS, 640)).toBe(320);
  });

  it('is where the sheet rests when it has none', () => {
    expect(nextSnap([], 500)).toBe(500);
  });
});

describe('<Drawer.Handle>', () => {
  it('steps the sheet to its next height on a press', () => {
    const onSnapPointChange = vi.fn();
    render(<Snapping onSnapPointChange={onSnapPointChange} />);

    fireEvent.click(screen.getByLabelText('Resize'));

    expect(onSnapPointChange.mock.lastCall?.[0]).toBe(640);
  });

  it('steps the sheet on OK once the D-pad is on it', () => {
    const onSnapPointChange = vi.fn();
    render(
      <FocusScope>
        <Snapping onSnapPointChange={onSnapPointChange} />
      </FocusScope>,
    );

    press('ArrowUp');
    press('Enter');

    expect(onSnapPointChange.mock.lastCall?.[0]).toBe(640);
  });

  it('draws nothing on a sheet with one height to rest at', () => {
    render(<Snapping points={[320]} />);

    expect(screen.queryByLabelText('Resize')).toBeNull();
  });
});
