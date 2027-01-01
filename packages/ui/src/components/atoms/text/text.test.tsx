import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { declared } from '#ui/testing';
import { Text } from './text.component';

const halo = (words: string) => declared(screen.getByText(words), 'textShadow');

describe('Text', () => {
  it('leaves the native line-break strategy off the page', () => {
    render(<Text accessibilityRole="header">한국어 문장을 단어 사이에서만 줄바꿈합니다</Text>);

    const host = screen.getByRole('heading');

    expect([...host.attributes].map((attribute) => attribute.name)).not.toContain(
      'linebreakstrategyios',
    );
  });

  it('lays a halo under a string set on artwork', () => {
    render(<Text onArt>Dune</Text>);

    expect(getComputedStyle(screen.getByText('Dune')).textShadow).toContain('8px');
  });

  it('lays the ground of the page under an ink of the theme, and dark under white', () => {
    render(
      <>
        <Text onArt>Dune</Text>
        <Text color="white/85" onArt>
          2021
        </Text>
      </>,
    );

    expect(halo('Dune')).not.toBe(halo('2021'));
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

  it('leaves room for the foot of a letter where a tight title is cut to a few lines', () => {
    render(
      <>
        <Text variant="hero" lines={2}>
          Paper Boats
        </Text>
        <Text variant="h1" lines={2}>
          Night Harbour
        </Text>
        <Text variant="hero">Seven Bridges</Text>
      </>,
    );

    expect(declared(screen.getByText('Paper Boats'), 'overflowClipMargin')).toBe('0.1em');
    expect(declared(screen.getByText('Night Harbour'), 'overflowClipMargin')).not.toBe('0.1em');
    expect(declared(screen.getByText('Seven Bridges'), 'overflowClipMargin')).not.toBe('0.1em');
  });

  it.each([
    ['h1', '1'],
    ['hero', '1'],
    ['h2', '2'],
    ['cardTitle', '2'],
  ] as const)('ranks a header set in %s at level %s', (variant, level) => {
    render(
      <Text variant={variant} accessibilityRole="header">
        Heat
      </Text>,
    );

    expect(screen.getByRole('heading', { name: 'Heat' }).getAttribute('aria-level')).toBe(level);
  });

  it('is a heading of the level it is given, whatever its look', () => {
    render(<Text level={3}>Cast</Text>);

    expect(screen.getByRole('heading', { level: 3, name: 'Cast' })).toBeTruthy();
  });

  it('is no heading where the caller asked for none', () => {
    render(<Text variant="h1">Heat</Text>);

    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('draws no halo under a string on the page ground', () => {
    render(<Text>Dune</Text>);

    expect(getComputedStyle(screen.getByText('Dune')).textShadow).not.toContain('8px');
  });
});
