// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DirectionContext,
  mirroredGradient,
  useDirection,
  useLineGradient,
  useLineKeys,
  useTowardsEnd,
} from './direction';
import { DirectionRoot } from './direction-root.component';

afterEach(cleanup);

function Probe() {
  return <span data-testid="probe">{useDirection()}</span>;
}

describe('useDirection', () => {
  it('reads left to right where nothing says otherwise', () => {
    render(<Probe />);

    expect(screen.getByTestId('probe').textContent).toBe('ltr');
  });

  it('reads the direction the nearest provider names', () => {
    render(
      <DirectionContext value="rtl">
        <Probe />
      </DirectionContext>,
    );

    expect(screen.getByTestId('probe').textContent).toBe('rtl');
  });
});

function Distance() {
  return <span data-testid="distance">{useTowardsEnd(12)}</span>;
}

describe('useTowardsEnd', () => {
  it('keeps a distance to the right in a layout that runs left to right', () => {
    render(<Distance />);

    expect(screen.getByTestId('distance').textContent).toBe('12');
  });

  it('turns a distance to the left in a layout that runs right to left', () => {
    render(
      <DirectionContext value="rtl">
        <Distance />
      </DirectionContext>,
    );

    expect(screen.getByTestId('distance').textContent).toBe('-12');
  });
});

describe('mirroredGradient', () => {
  it('turns a horizontal ramp the other way round', () => {
    expect(mirroredGradient('linear-gradient(90deg, #000 5%, transparent 60%)')).toBe(
      'linear-gradient(270deg, #000 5%, transparent 60%)',
    );
  });

  it('turns a diagonal ramp about the vertical', () => {
    expect(mirroredGradient('linear-gradient(135deg, red, blue)')).toBe(
      'linear-gradient(225deg, red, blue)',
    );
  });

  it('leaves a vertical ramp as it was', () => {
    const ramp =
      'linear-gradient(0deg, #000 1%, transparent 48%), linear-gradient(180deg, red, blue)';

    expect(mirroredGradient(ramp)).toBe(ramp);
  });

  it('swaps a named side, alone or after a vertical one', () => {
    expect(mirroredGradient('linear-gradient(to right, red, blue)')).toBe(
      'linear-gradient(to left, red, blue)',
    );
    expect(mirroredGradient('linear-gradient(to top left, red, blue)')).toBe(
      'linear-gradient(to top right, red, blue)',
    );
  });
});

function Keys() {
  const { back, ahead } = useLineKeys();
  return <span data-testid="keys">{`${back} ${ahead}`}</span>;
}

describe('useLineKeys', () => {
  it('walks back with left and ahead with right in a layout running left to right', () => {
    render(<Keys />);

    expect(screen.getByTestId('keys').textContent).toBe('left right');
  });

  it('walks back with right and ahead with left in a layout running right to left', () => {
    render(
      <DirectionContext value="rtl">
        <Keys />
      </DirectionContext>,
    );

    expect(screen.getByTestId('keys').textContent).toBe('right left');
  });
});

function Ramp() {
  return <span data-testid="ramp">{useLineGradient('linear-gradient(90deg, red, blue)')}</span>;
}

describe('useLineGradient', () => {
  it('keeps the ramp as written in a layout that runs left to right', () => {
    render(<Ramp />);

    expect(screen.getByTestId('ramp').textContent).toBe('linear-gradient(90deg, red, blue)');
  });

  it('mirrors the ramp in a layout that runs right to left', () => {
    render(
      <DirectionContext value="rtl">
        <Ramp />
      </DirectionContext>,
    );

    expect(screen.getByTestId('ramp').textContent).toBe('linear-gradient(270deg, red, blue)');
  });
});

describe('DirectionRoot', () => {
  it('runs a tree right to left for a language written that way', () => {
    render(
      <DirectionRoot locale="he">
        <Probe />
      </DirectionRoot>,
    );

    const probe = screen.getByTestId('probe');
    expect(probe.textContent).toBe('rtl');
    expect(probe.closest('[dir]')?.getAttribute('dir')).toBe('rtl');
  });

  it('hydrates a page rendered left to right as it was, then turns it', async () => {
    const host = document.createElement('div');
    host.innerHTML = renderToString(
      <DirectionRoot locale="en">
        <Probe />
      </DirectionRoot>,
    );
    document.body.append(host);
    const mismatches: unknown[] = [];

    await act(async () => {
      hydrateRoot(
        host,
        <DirectionRoot locale="ar">
          <Probe />
        </DirectionRoot>,
        { onRecoverableError: (error) => mismatches.push(error) },
      );
    });

    const probe = host.querySelector('[data-testid="probe"]');
    expect(mismatches).toEqual([]);
    expect([probe?.textContent, probe?.closest('[dir]')?.getAttribute('dir')]).toEqual([
      'rtl',
      'rtl',
    ]);
    host.remove();
  });

  it('adds nothing to a tree that runs the way the one around it does', () => {
    const { container } = render(
      <DirectionRoot locale="fr">
        <Probe />
      </DirectionRoot>,
    );

    expect(container.firstElementChild).toBe(screen.getByTestId('probe'));
    expect(screen.getByTestId('probe').textContent).toBe('ltr');
  });
});
