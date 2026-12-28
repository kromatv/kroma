import type { FlagValues } from '@kromatv/client/flags';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Feature } from './feature.component';
import { FlagsProvider } from './flags';

const ON = { watchTogether: true };
const OFF = { watchTogether: false };

const draw = (flags: FlagValues, fallback?: string) =>
  render(
    <FlagsProvider value={flags}>
      <Feature flag="watchTogether" fallback={fallback}>
        rooms
      </Feature>
    </FlagsProvider>,
  );

describe('Feature', () => {
  it('draws what is inside for an account that has it', () => {
    draw(ON, 'nothing yet');

    expect(screen.getByText('rooms')).toBeTruthy();
    expect(screen.queryByText('nothing yet')).toBeNull();
  });

  it('draws the fallback for an account without it', () => {
    draw(OFF, 'nothing yet');

    expect(screen.getByText('nothing yet')).toBeTruthy();
    expect(screen.queryByText('rooms')).toBeNull();
  });

  it('draws nothing for an account without it when there is no fallback', () => {
    const { container } = draw(OFF);

    expect(container.textContent).toBe('');
  });

  it('follows a change', () => {
    const { rerender, container } = render(
      <FlagsProvider value={OFF}>
        <Feature flag="watchTogether">rooms</Feature>
      </FlagsProvider>,
    );

    rerender(
      <FlagsProvider value={ON}>
        <Feature flag="watchTogether">rooms</Feature>
      </FlagsProvider>,
    );

    expect(container.textContent).toBe('rooms');
  });

  it('draws a released feature where no account was handed down', () => {
    const { container } = render(<Feature flag="watchTogether">rooms</Feature>);

    expect(container.textContent).toBe('rooms');
  });
});
