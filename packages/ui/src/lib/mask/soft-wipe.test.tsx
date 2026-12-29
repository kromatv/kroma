import { render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { describe, expect, it } from 'vitest';
import { declared } from '#ui/testing';
import { SoftWipe } from './soft-wipe.component';

function edge(side: 'left' | 'right') {
  render(
    <SoftWipe soft={200} side={side}>
      <Text>A film</Text>
    </SoftWipe>,
  );
  const layer = screen.getByText('A film').parentElement ?? document.body;
  return {
    mask: declared(layer, 'mask-image') ?? '',
    reach: declared(layer, side),
  };
}

describe('<SoftWipe>', () => {
  it('reaches past the start of the page, and is whole where the page begins', () => {
    const { mask, reach } = edge('left');

    expect(reach).toBe('-200px');
    expect(mask).toMatch(/^linear-gradient\(to right, rgba\(0, ?0, ?0, ?0\) 0px/);
    expect(mask).toMatch(/rgba\(0, ?0, ?0, ?1\) 200px\)$|rgb\(0, ?0, ?0\) 200px\)$/);
  });

  it('is the other way round in a language written right to left', () => {
    const { mask, reach } = edge('right');

    expect(reach).toBe('-200px');
    expect(mask).toContain('to left');
  });
});
