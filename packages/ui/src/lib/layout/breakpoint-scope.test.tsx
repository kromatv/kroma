// @vitest-environment jsdom
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { KitProvider } from '#ui/configure';
import { sv, useSv } from '#ui/core/recipe';
import { styles } from '#ui/core/styles';
import { createTheme } from '#ui/core/theme';
import { useBreakpoint } from '#ui/core/use-breakpoint.hook';
import { layout, measuring } from '#ui/testing';
import { BreakpointScope } from './breakpoint-scope.component';

const s = styles({ pane: { px: 8, '@md': { px: 24 }, '@lg': { px: 32 } } });

function Probe() {
  return (
    <Box testID="probe" style={s.pane}>
      <Text>{useBreakpoint()}</Text>
    </Box>
  );
}

function inPane(windowWidth: number, children: ReactNode = <Probe />) {
  return render(
    <KitProvider config={{ designWidth: windowWidth }}>
      <BreakpointScope>{children}</BreakpointScope>
    </KitProvider>,
  );
}

const PER_STEP: object = { p: { base: 2, lg: 40 } };

const CARD = sv({ base: { py: 4, '@md': { py: 20 } } });

function Card() {
  const paint = useSv(CARD)();
  return <Box testID="probe" style={paint.root} />;
}

function probe(container: HTMLElement): HTMLElement {
  const found = container.querySelector('[data-testid="probe"]');
  if (!(found instanceof HTMLElement)) {
    throw new TypeError('no probe on screen');
  }
  return found;
}

describe('BreakpointScope', () => {
  it("keeps the window's step until the pane has a width", () => {
    const { container } = inPane(1200);

    expect(container.textContent).toBe('lg');
  });

  it("names the pane's step once it is measured, whatever the window is", () => {
    const { container } = inPane(1200);

    layout(measuring(container), { width: 540 });

    expect(container.textContent).toBe('base');
  });

  it('follows the pane across a step as it is resized', () => {
    const { container } = inPane(1200);
    const pane = measuring(container);

    layout(pane, { width: 540 });
    layout(pane, { width: 860 });

    expect(container.textContent).toBe('md');
  });

  it("resolves a declaration bound in the pane at the pane's step", () => {
    const { container } = inPane(1440);

    layout(measuring(container), { width: 700 });

    expect(getComputedStyle(probe(container)).paddingLeft).toBe('24px');
  });

  it("resolves a prop stated per step at the pane's step", () => {
    const { container } = inPane(1440, <Box testID="probe" {...PER_STEP} />);

    layout(measuring(container), { width: 500 });

    expect(getComputedStyle(probe(container)).paddingTop).toBe('2px');
  });

  it("compiles a recipe used in the pane at the pane's step", () => {
    const { container } = inPane(500, <Card />);

    layout(measuring(container), { width: 640 });

    expect(getComputedStyle(probe(container)).paddingTop).toBe('20px');
  });

  it("keeps the root's palette", () => {
    const { container } = render(
      <KitProvider config={{ theme: createTheme({ colors: { accent: '#FF0000' } }) }}>
        <BreakpointScope>
          <Box testID="probe" bg="accent" />
        </BreakpointScope>
      </KitProvider>,
    );

    layout(measuring(container), { width: 640 });

    expect(getComputedStyle(probe(container)).backgroundColor).toBe('rgb(255, 0, 0)');
  });
});
