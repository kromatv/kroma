import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { breakpoint } from '#ui/core/tokens';
import { onScreen } from '#ui/testing';
import { createStyleTestHost } from '#ui/testing-style';
import { Showcase } from './showcase.component';
import { APPS } from './showcase.fixtures';

const PHONE = 390;
const LARGE_MARK = '184px';
const SMALL_MARK = '44px';

const styleHost = createStyleTestHost();

afterEach(() => {
  styleHost.pinDesignWidth();
});

function show(onPress = vi.fn(), apps: readonly (typeof APPS)[number][] = APPS) {
  return styleHost.render(
    onScreen(
      <Showcase.Root>
        {apps.map((app) => (
          <Showcase.Item key={app.name} ramp={app.ramp} onPress={() => onPress(app.name)}>
            <Showcase.Media src={app.icon} />
            <Showcase.GroupLabel>{app.category}</Showcase.GroupLabel>
            <Showcase.Title>{app.tagline}</Showcase.Title>
            <Showcase.Label>{app.name}</Showcase.Label>
          </Showcase.Item>
        ))}
      </Showcase.Root>,
    ),
  );
}

const marksOf = (container: HTMLElement, side: string) =>
  [...container.querySelectorAll('div')].filter((box) => getComputedStyle(box).width === side);

describe('<Showcase>', () => {
  it('names each cover by its label, and presses it as one control', () => {
    const onPress = vi.fn();
    show(onPress);

    fireEvent.click(screen.getByRole('button', { name: 'Lights' }));

    expect(screen.getAllByRole('button')).toHaveLength(APPS.length);
    expect(onPress).toHaveBeenCalledWith('Lights');
  });

  it('lets the first cover lead on a wide screen', () => {
    styleHost.pinDesignWidth(breakpoint.lg);

    const { container } = show();

    expect(marksOf(container, LARGE_MARK)).toHaveLength(1);
    expect(marksOf(container, SMALL_MARK)).toHaveLength(APPS.length - 1);
  });

  it('makes them all the same on a phone', () => {
    styleHost.pinDesignWidth(PHONE);

    const { container } = show();

    expect(marksOf(container, LARGE_MARK)).toHaveLength(0);
    expect(marksOf(container, SMALL_MARK)).toHaveLength(APPS.length);
  });

  it('draws a lone cover', () => {
    show(vi.fn(), APPS.slice(0, 1));

    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
