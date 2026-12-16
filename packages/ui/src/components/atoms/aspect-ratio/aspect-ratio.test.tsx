// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { declared } from '#ui/testing';
import { AspectRatio } from './aspect-ratio.component';

afterEach(cleanup);

const frameOf = (child: HTMLElement): HTMLElement => {
  const frame = child.parentElement;
  if (!frame) {
    throw new Error('the child has no frame');
  }
  return frame;
};

describe('the frame', () => {
  it('keeps the ratio it is given and clips what it holds', () => {
    render(
      <AspectRatio ratio={16 / 9}>
        <Box accessibilityLabel="art" />
      </AspectRatio>,
    );

    const frame = frameOf(screen.getByLabelText('art'));

    expect(declared(frame, 'aspectRatio')).toBe(`${16 / 9} / 1`);
    expect(declared(frame, 'overflowX')).toBe('hidden');
    expect(declared(frame, 'overflowY')).toBe('hidden');
  });

  it('lays its child over the whole box', () => {
    render(
      <AspectRatio ratio={1}>
        <Box accessibilityLabel="art" />
      </AspectRatio>,
    );

    const child = screen.getByLabelText('art');

    expect(declared(child, 'position')).toBe('absolute');
    expect(declared(child, 'top')).toBe('0px');
    expect(declared(child, 'bottom')).toBe('0px');
  });
});

describe('the corner', () => {
  it('is the one it is given', () => {
    render(
      <AspectRatio ratio={1} radius={13}>
        <Box accessibilityLabel="art" />
      </AspectRatio>,
    );

    expect(declared(frameOf(screen.getByLabelText('art')), 'borderTopLeftRadius')).toBe('13px');
  });

  it('nests inside the container it sits in when it is given none', () => {
    render(
      <RingScope placement="outside" corner={16} inset={6}>
        <AspectRatio ratio={1}>
          <Box accessibilityLabel="art" />
        </AspectRatio>
      </RingScope>,
    );

    expect(declared(frameOf(screen.getByLabelText('art')), 'borderTopLeftRadius')).toBe('10px');
  });
});
