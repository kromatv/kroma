import { render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { declared } from '#ui/testing';
import { FrameMask } from './frame-mask.component';

vi.mock('#ui/lib/mask/gpu-masks', () => ({ GPU_MASKS: true, PAGE_MASKS: true }));
vi.mock('#ui/lib/mask/stable-masked-view.component', () => import('./native-mask.fixture'));
vi.mock('react-native-svg', () => import('./native-mask.fixture'));

describe('<FrameMask>', () => {
  it('hides what is above the inset, and fades it back in below', () => {
    render(
      <FrameMask inset={104} active>
        <Text>page</Text>
      </FrameMask>,
    );

    const above = screen.getByTestId('ramp').previousElementSibling ?? document.body;
    expect(declared(above, 'height')).toBe('104px');
    expect(screen.getByTestId('ramp').textContent).toBe('#000 0 at 0#000 1 at 1');
    expect(screen.getByText('page')).toBeTruthy();
  });

  it('shows the whole page while it is not active', () => {
    render(
      <FrameMask inset={104} active={false}>
        <Text>page</Text>
      </FrameMask>,
    );

    expect(screen.queryByTestId('ramp')).toBeNull();
    expect(screen.getByTestId('masked').textContent).toBe('page');
  });

  it('keeps a page that fills it at the edges it has without the mask', () => {
    render(
      <FrameMask inset={104} active>
        <Text>page</Text>
      </FrameMask>,
    );

    expect(declared(screen.getByTestId('masked'), 'margin-left')).toBe('-24px');
    expect(declared(screen.getByTestId('content'), 'margin-left')).toBe('24px');
    expect(declared(screen.getByTestId('content'), 'padding-left')).toBe('0px');
  });

  it('draws the page as it is where a mask its size is costly', async () => {
    vi.resetModules();
    vi.doMock('#ui/lib/mask/gpu-masks', () => ({ GPU_MASKS: true, PAGE_MASKS: false }));
    const { FrameMask: Plain } = await import('./frame-mask.component');

    render(
      <Plain inset={104} active>
        <Text>page</Text>
      </Plain>,
    );

    expect(screen.queryByTestId('masked')).toBeNull();
    expect(screen.getByText('page')).toBeTruthy();
  });
});
