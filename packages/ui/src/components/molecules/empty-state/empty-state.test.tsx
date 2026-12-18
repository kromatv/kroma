// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { declared } from '#ui/testing';
import { EmptyState, type EmptyStateSize } from './empty-state.component';

afterEach(cleanup);

const SIZES: readonly EmptyStateSize[] = ['sm', 'md', 'tv'];

// react-native-web resolves styles to classes, so the frame is read back as
// what the two axes declare through them.
const FRAME = ['flex-grow', 'margin-top', 'padding-top', 'padding-bottom'] as const;

function frameOf(container: HTMLElement): string {
  const root = container.firstElementChild as HTMLElement;
  return FRAME.map((property) => `${property}=${declared(root, property) ?? ''}`).join(' ');
}

function glyphWidth(container: HTMLElement): string | null {
  return container.querySelector('svg')?.getAttribute('width') ?? null;
}

describe('<EmptyState>', () => {
  it('renders the whole column from its parts', () => {
    const { container } = render(
      <EmptyState.Root icon="mood-empty">
        <EmptyState.Title>Aucun resultat</EmptyState.Title>
        <EmptyState.Hint>Essayez un autre terme.</EmptyState.Hint>
        <EmptyState.Detail>GET /api/module/tv.kroma.remote/remote 502</EmptyState.Detail>
        <EmptyState.Actions>
          <Text>Reessayer</Text>
        </EmptyState.Actions>
      </EmptyState.Root>,
    );
    expect(glyphWidth(container)).toBe('26');
    expect(screen.getByText('Aucun resultat')).toBeTruthy();
    expect(screen.getByText('Essayez un autre terme.')).toBeTruthy();
    expect(screen.getByText('GET /api/module/tv.kroma.remote/remote 502')).toBeTruthy();
    expect(screen.getByText('Reessayer')).toBeTruthy();
  });

  it('never leaves the last word of a title or a hint alone on its line', () => {
    render(
      <EmptyState.Root size="tv">
        <EmptyState.Title>Your list is empty.</EmptyState.Title>
        <EmptyState.Hint>Add a title and you will find it here.</EmptyState.Hint>
      </EmptyState.Root>,
    );

    const title = screen.getByText('Your list is empty.').textContent;
    const hint = screen.getByText('Add a title and you will find it here.').textContent;

    expect(title).toBe('Your list is\u00a0empty.');
    expect(hint).toBe('Add a title and you will find it\u00a0here.');
  });

  it('draws the same mark whether it comes from the icon or from a written media', () => {
    const sugar = render(<EmptyState.Root icon="mood-empty" />).container.innerHTML;
    cleanup();
    const part = render(
      <EmptyState.Root>
        <EmptyState.Media name="mood-empty" />
      </EmptyState.Root>,
    ).container.innerHTML;
    expect(part).toBe(sugar);
  });

  it.each([
    ['sm', '24'],
    ['md', '26'],
    ['tv', '40'],
  ] as const)('hands a part the %s the Root was given', (size, width) => {
    const { container } = render(
      <EmptyState.Root size={size}>
        <EmptyState.Media name="mood-empty" />
      </EmptyState.Root>,
    );
    expect(glyphWidth(container)).toBe(width);
  });

  it('offsets an inline state by its size, and fills the same way at every size', () => {
    const inline = SIZES.map((size) =>
      frameOf(
        render(
          <EmptyState.Root size={size}>
            <EmptyState.Title>x</EmptyState.Title>
          </EmptyState.Root>,
        ).container,
      ),
    );
    cleanup();
    const filled = SIZES.map((size) =>
      frameOf(
        render(
          <EmptyState.Root size={size} layout="fill">
            <EmptyState.Title>x</EmptyState.Title>
          </EmptyState.Root>,
        ).container,
      ),
    );
    expect(new Set(inline).size).toBe(SIZES.length);
    expect(new Set(filled).size).toBe(1);
    expect(filled[0]).not.toBe(inline[1]);
  });

  it.each(SIZES)('holds a %s inline state off both edges, never only the top', (size) => {
    const { container } = render(
      <EmptyState.Root size={size}>
        <EmptyState.Title>x</EmptyState.Title>
      </EmptyState.Root>,
    );
    const frame = frameOf(container);
    expect(frame).toMatch(/margin-top=(0px)? /);
    expect(frame).toMatch(/padding-top=\d/);
    expect(frame).toMatch(/padding-bottom=\d/);
  });

  it.each(SIZES)('keeps a %s state that fills the page off its sides', (size) => {
    const { container } = render(
      <EmptyState.Root size={size} layout="fill">
        <EmptyState.Title>x</EmptyState.Title>
      </EmptyState.Root>,
    );
    const root = container.firstElementChild;

    expect(root && declared(root, 'padding-left')).toMatch(/^[1-9]/);
    expect(root && declared(root, 'padding-right')).toMatch(/^[1-9]/);
  });

  it.each(SIZES)('leaves more room under a %s state that fills the page than above it', (size) => {
    const { container } = render(
      <EmptyState.Root size={size} layout="fill">
        <EmptyState.Title>x</EmptyState.Title>
      </EmptyState.Root>,
    );
    const root = container.firstElementChild;
    const above = Number(root?.firstElementChild && declared(root.firstElementChild, 'flex-grow'));
    const below = Number(root?.lastElementChild && declared(root.lastElementChild, 'flex-grow'));

    expect(above).toBeGreaterThan(0);
    expect(below).toBeGreaterThan(above);
  });

  it('refuses a part used outside the Root, rather than rendering something wrong', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<EmptyState.Title>Aucun resultat</EmptyState.Title>)).toThrow(
      /EmptyState.Title/,
    );
    quiet.mockRestore();
  });
});
