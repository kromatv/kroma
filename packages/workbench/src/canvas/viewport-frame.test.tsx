// @vitest-environment jsdom

import { Text } from '@kromatv/ui/kit';
import { declared, layout, onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ViewportFrame } from './viewport-frame.component';

afterEach(cleanup);

type FrameProps = Omit<Parameters<typeof ViewportFrame>[0], 'children'>;

const COMPONENT = 'the component';

function show(props: Partial<FrameProps> = {}): Element[] {
  const { container } = render(
    onScreen(
      <ViewportFrame viewport="fit" surface="bg" pad={0} {...props}>
        <Text>{COMPONENT}</Text>
      </ViewportFrame>,
    ),
  );
  return [...container.querySelectorAll('div')].filter((node) =>
    Boolean(Reflect.get(node, '__reactLayoutHandler')),
  );
}

function measure(node: Element | undefined, width: number, height: number): void {
  layout(node ?? document.body, { width, height });
}

function holding(property: string, value: string): Element | null {
  let node: Element | null = screen.getByText(COMPONENT);
  while (node && declared(node, property) !== value) {
    node = node.parentElement;
  }
  return node;
}

const caption = () => screen.queryByText(/%|×/)?.textContent;

describe('a component on the stage', () => {
  it('is drawn at its own size while it fits', () => {
    const [stage, natural] = show();

    measure(stage, 900, 600);
    measure(natural, 836, 100);

    expect(caption()).toBeUndefined();
    expect(holding('transform', 'scale(1)')).toBeNull();
  });

  it('is scaled down once wider than the stage, which says by how much', () => {
    const [stage, natural] = show();

    measure(stage, 900, 600);
    measure(natural, 1672, 200);

    expect(caption()).toBe('Fit  ·  1672 × 200  ·  50%');
    expect(holding('transform', 'scale(0.5)')).toBeTruthy();
    expect(holding('width', '836px')).toBe(holding('height', '100px'));
  });

  it('counts the padding around it as room it does not have', () => {
    const [stage, natural] = show({ pad: 18, inset: 32 });

    measure(stage, 900, 600);
    measure(natural, 1600, 200);

    expect(caption()).toBe('Fit  ·  1600 × 200  ·  50%');
  });

  it('is never scaled when it declares a width, and scrolls instead', () => {
    const [stage] = show({ width: 1100 });

    measure(stage, 900, 600);

    expect(holding('width', '1100px')).toBeTruthy();
    expect(holding('overflow-x', 'auto')).toBeTruthy();
    expect(caption()).toBeUndefined();
  });

  it('does not scroll when the width it declares fits', () => {
    const [stage] = show({ width: 700 });

    measure(stage, 900, 600);

    expect(holding('width', '700px')).toBeTruthy();
    expect(holding('overflow-x', 'auto')).toBeNull();
  });
});

describe('a component in a device', () => {
  it('is drawn at the device’s own size, and names it', () => {
    show({ viewport: 'phone' });

    expect(caption()).toBe('Phone  ·  390 × 844  ·  portrait');
    expect(holding('width', '390px')).toBe(holding('height', '844px'));
    expect(holding('transform', 'scale(1)')).toBeTruthy();
  });

  it('turns a device that turns, and no other', () => {
    show({ viewport: 'phone', rotate: true });
    expect(caption()).toBe('Phone  ·  844 × 390  ·  landscape');
    cleanup();

    show({ viewport: 'tv', rotate: true });
    expect(caption()).toBe('TV  ·  1920 × 1080');
  });

  it('shrinks to the room there is, on its tighter side', () => {
    const [stage] = show({ viewport: 'phone' });

    measure(stage, 2000, 496);

    expect(caption()).toBe('Phone  ·  390 × 844  ·  portrait  ·  50%');
    expect(holding('transform', 'scale(0.5)')).toBeTruthy();
    expect(holding('border-top-width', '2px') ?? holding('border-width', '2px')).toBeTruthy();
  });

  it('never grows past the device’s own size', () => {
    const [stage] = show({ viewport: 'phone' });

    measure(stage, 4000, 4000);

    expect(holding('transform', 'scale(1)')).toBeTruthy();
  });
});
