// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Badge, qualityTone } from './badge.component';

afterEach(cleanup);

const box = (text: string) => screen.getByText(text).parentElement;

describe('Badge', () => {
  it('draws its glyph before the label', () => {
    const { container } = render(
      <Badge tone="neutral" icon="rosette-discount-check">
        Verified
      </Badge>,
    );

    const glyph = container.querySelector('.tabler-icon-rosette-discount-check');
    expect(glyph).toBeTruthy();
    expect(box('Verified')?.firstElementChild).toBe(glyph);
  });

  it('puts a spinner in the glyph place while it is busy', () => {
    const { container } = render(
      <Badge tone="danger" icon="trash" loading>
        Deleting
      </Badge>,
    );

    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(container.querySelector('.tabler-icon-trash')).toBeNull();
  });

  it('draws an edge and no wash when outlined', () => {
    render(<Badge variant="outline">Outline</Badge>);

    const style = getComputedStyle(box('Outline') ?? document.body);
    expect(style.borderTopWidth).toBe('1px');
    expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('draws neither an edge nor a wash as a ghost', () => {
    render(<Badge variant="ghost">Ghost</Badge>);

    const style = getComputedStyle(box('Ghost') ?? document.body);
    expect(style.borderTopWidth).not.toBe('1px');
    expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('spells its tone when it is given no text', () => {
    render(<Badge tone="HDR" />);

    expect(screen.getByText('HDR')).toBeTruthy();
  });
});

describe('qualityTone', () => {
  it('maps the catalogue strings it knows and gives the rest the amber', () => {
    expect([qualityTone('HDR'), qualityTone('H.265'), qualityTone('FR')]).toEqual([
      'HDR',
      'H.265',
      '4K',
    ]);
  });
});
