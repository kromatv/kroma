import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FactStrip } from './fact-strip.component';

describe('<FactStrip>', () => {
  it('reads each fact as its label and its value, in the order they are written', () => {
    const { container } = render(
      <FactStrip.Root>
        <FactStrip.Item>
          <FactStrip.Label>Version</FactStrip.Label>
          <FactStrip.Value>0.7.112</FactStrip.Value>
        </FactStrip.Item>
        <FactStrip.Item>
          <FactStrip.Label>Size</FactStrip.Label>
          <FactStrip.Value>997 KB</FactStrip.Value>
        </FactStrip.Item>
      </FactStrip.Root>,
    );

    expect(container.textContent).toBe('Version0.7.112Size997 KB');
  });

  it('draws the glyph of a fact that has one', () => {
    const { container } = render(
      <FactStrip.Root>
        <FactStrip.Item>
          <FactStrip.Value icon="download">Downloads</FactStrip.Value>
        </FactStrip.Item>
        <FactStrip.Item>
          <FactStrip.Value>KROMA</FactStrip.Value>
        </FactStrip.Item>
      </FactStrip.Root>,
    );

    expect(screen.getByText('Downloads')).toBeTruthy();
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });
});
