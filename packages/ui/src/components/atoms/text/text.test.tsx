// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { declared } from '#ui/testing';
import { Text } from './text.component';

describe('Text', () => {
  it('leaves the native line-break strategy off the page', () => {
    render(<Text accessibilityRole="header">한국어 문장을 단어 사이에서만 줄바꿈합니다</Text>);

    const host = screen.getByRole('heading');

    expect([...host.attributes].map((attribute) => attribute.name)).not.toContain(
      'linebreakstrategyios',
    );
  });

  it('lays a dark halo under a string set on artwork', () => {
    render(<Text onArt>Dune</Text>);

    expect(getComputedStyle(screen.getByText('Dune')).textShadow).toContain('8px');
  });

  it('gives way in a row, as a browser lays text out, rather than pushing its neighbours off', () => {
    render(<Text>Toutes les bibliothèques</Text>);

    expect(getComputedStyle(screen.getByText('Toutes les bibliothèques')).flexShrink).toBe('1');
  });

  it('holds its width where the caller says it must', () => {
    render(<Text shrink={0}>18+</Text>);

    expect(getComputedStyle(screen.getByText('18+')).flexShrink).toBe('0');
  });

  it('sets its digits to one width where the caller asks for a column', () => {
    render(
      <>
        <Text tabular>1:07:12</Text>
        <Text>2021</Text>
      </>,
    );

    expect(declared(screen.getByText('1:07:12'), 'fontVariant')).toBe('tabular-nums');
    expect(declared(screen.getByText('2021'), 'fontVariant')).not.toBe('tabular-nums');
  });

  it('starts a single line at the edge its language reads from, and lets a block inherit', () => {
    render(
      <>
        <Text>Dune</Text>
        <Text lines={2}>A noble family</Text>
      </>,
    );

    expect(getComputedStyle(screen.getByText('Dune')).textAlign).toBe('left');
    expect(getComputedStyle(screen.getByText('A noble family')).textAlign).not.toBe('left');
  });

  it('draws no halo under a string on the page ground', () => {
    render(<Text>Dune</Text>);

    expect(getComputedStyle(screen.getByText('Dune')).textShadow).not.toContain('8px');
  });
});
