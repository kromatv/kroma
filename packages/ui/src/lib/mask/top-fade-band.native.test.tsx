// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contentRoot, declared, layout } from '#ui/testing';
import { TopFadeBand } from './top-fade-band.component';

vi.mock('#ui/lib/mask/gpu-masks', () => ({ GPU_MASKS: true, PAGE_MASKS: true }));
vi.mock('#ui/lib/mask/stable-masked-view.component', () => import('./native-mask.fixture'));
vi.mock('react-native-svg', () => import('./native-mask.fixture'));

afterEach(cleanup);

describe('<TopFadeBand>', () => {
  it('fades to the ground colour over the top edge while it is active', () => {
    const { container } = render(<TopFadeBand inset={20} active />);

    expect(declared(screen.getByTestId('ramp'), 'height')).toBe('100px');
    expect(screen.getByTestId('ramp').textContent).toContain('1 at 0.2');
    expect(declared(contentRoot(container), 'opacity')).toBe('1');
  });

  it('is there but unseen while it is not active', () => {
    const { container } = render(<TopFadeBand inset={20} active={false} />);

    expect(declared(contentRoot(container), 'opacity')).toBe('0');
  });

  it('draws the backdrop where the page has it, once the band knows its height', () => {
    const { container } = render(
      <TopFadeBand inset={20} active offset={30}>
        <Text>backdrop</Text>
      </TopFadeBand>,
    );

    expect(screen.queryByText('backdrop')).toBeNull();

    layout(contentRoot(container), { height: 700 });

    const backdrop = screen.getByText('backdrop').parentElement ?? document.body;
    expect(declared(backdrop, 'top')).toBe('-30px');
    expect(declared(backdrop, 'height')).toBe('730px');
    expect(declared(screen.getByTestId('masked'), 'height')).toBe('100px');
  });
});
