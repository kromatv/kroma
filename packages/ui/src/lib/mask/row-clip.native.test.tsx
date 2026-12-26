import { render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OnGround } from './on-ground';
import { RowClip } from './row-clip.component';

const device = vi.hoisted(() => ({ television: true }));
vi.mock('#ui/lib/input/input-kind', () => ({
  keyedEdges: (scoped: unknown) => scoped === true && device.television,
}));
vi.mock('./stable-masked-view.component', () => import('./native-mask.fixture'));

const FADE = { start: true, end: true, reach: 32, ramp: 100 };

afterEach(() => {
  device.television = true;
});

function clip({ onGround }: { onGround: boolean }) {
  const { container } = render(
    <OnGround value={onGround}>
      <RowClip fade={FADE} style={{ top: 8 }}>
        <Text>tiles</Text>
      </RowClip>
    </OnGround>,
  );
  return { masked: screen.queryByTestId('masked'), drawn: container.children.length };
}

describe('<RowClip>', () => {
  it('masks a row that stands over a picture', () => {
    expect(clip({ onGround: false }).masked?.textContent).toBe('tiles');
  });

  it('covers both ends of a row on the ground colour instead', () => {
    expect(clip({ onGround: true })).toEqual({ masked: null, drawn: 3 });
  });

  it('only clips where a finger scrolls the row', () => {
    device.television = false;

    expect(clip({ onGround: false })).toEqual({ masked: null, drawn: 1 });
  });
});
