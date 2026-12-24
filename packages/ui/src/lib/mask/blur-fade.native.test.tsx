// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FrostBackdropProps } from '#ui/components/atoms/frost';
import { type KitConfig, KitProvider } from '#ui/configure';
import { BlurFade, useBlurFades } from './blur-fade.component';

vi.mock('#ui/lib/mask/gpu-masks', () => ({ GPU_MASKS: true, PAGE_MASKS: true }));
vi.mock('#ui/lib/mask/stable-masked-view.component', () => import('./native-mask.fixture'));
vi.mock('react-native-svg', () => import('./native-mask.fixture'));

afterEach(cleanup);

const Blur = ({ tint }: FrostBackdropProps) => <i>{tint}</i>;

const Answer = () => <b>{String(useBlurFades())}</b>;

const inKit = (config: KitConfig, child: 'answer' | 'fade') =>
  render(
    <KitProvider config={config}>
      {child === 'answer' ? <Answer /> : <BlurFade whole={76} height={128} />}
    </KitProvider>,
  );

describe('<BlurFade>', () => {
  it.each(['dark', 'light'] as const)('masks the shell its %s blur out by its foot', (ground) => {
    inKit({ frost: Blur, ground }, 'fade');

    const masked = screen.getByTestId('masked');
    const ramp = within(masked).getByTestId('ramp').textContent;

    expect(within(masked).getByText(ground)).toBeTruthy();
    expect(ramp).toMatch(/^#000 1 at 0\.59/);
    expect(ramp).toMatch(/#000 0 at 1$/);
  });

  it('draws nothing in a shell with no blur', () => {
    const { container } = inKit({ ground: 'dark' }, 'fade');

    expect(container.textContent).toBe('');
  });
});

describe('useBlurFades', () => {
  it.each([
    [{ frost: Blur }, 'true'],
    [{ frost: Blur, frostEnabled: false }, 'false'],
    [{}, 'false'],
  ])('answers for the shell it is in', (config, answer) => {
    const { container } = inKit(config, 'answer');

    expect(container.textContent).toBe(answer);
  });
});
