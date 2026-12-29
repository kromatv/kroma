import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { DirectionRoot } from '#ui/lib/language/direction-root.component';
import { FillView } from './fill-view.component';

function drawn(bar: ReactElement): CSSStyleDeclaration {
  const { container } = render(bar);
  const view = container.querySelector('div:not(:has(div))');
  if (!view) {
    throw new Error('the bar draws nothing');
  }
  return getComputedStyle(view);
}

describe('a bar that fills', () => {
  it('takes the time it is given, at one pace, with no script behind it', () => {
    const { animationDuration, animationTimingFunction, animationName } = drawn(
      <FillView ms={8000} />,
    );

    expect(animationDuration).toBe('8000ms');
    expect(animationTimingFunction).toBe('linear');
    expect(animationName).not.toBe('none');
  });

  it('is full from the start when it is given no time', () => {
    expect(drawn(<FillView ms={0} />).animationName).toBe('none');
  });

  it('fills from the right in a language read from there', () => {
    const bar = drawn(
      <DirectionRoot locale="ar">
        <FillView ms={8000} />
      </DirectionRoot>,
    );

    expect(bar.transformOrigin).toBe('right');
  });
});
