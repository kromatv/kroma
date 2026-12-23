// @vitest-environment jsdom
import { act, render, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { Icon } from '#ui/components/atoms/icon';
import { declared } from '#ui/testing';
import { createIconLibrary, type IconLibrary, IconLibraryProvider, useHasGlyph } from './library';

it('renders root-owned glyphs and updates only the root that loads replacements', async () => {
  const a = createIconLibrary({ glyphs: { IconHeart: () => <span>A</span> }, loadGlyphs: null });
  const b = createIconLibrary({
    glyphs: { IconHeart: () => <span>B</span> },
    loadGlyphs: async () => ({ IconHeart: () => <span>loaded B</span> }),
  });
  const first = render(
    <IconLibraryProvider library={a}>
      <Icon name="heart" />
    </IconLibraryProvider>,
  );
  const second = render(
    <IconLibraryProvider library={b}>
      <Icon name="heart" />
    </IconLibraryProvider>,
  );
  expect(first.container.textContent).toBe('A');
  expect(second.container.textContent).toBe('B');
  await act(async () => {
    await b.load();
  });
  expect(first.container.textContent).toBe('A');
  expect(second.container.textContent).toBe('loaded B');
  first.unmount();
  expect(second.container.textContent).toBe('loaded B');
  second.unmount();
});

const provided = (library: IconLibrary) =>
  function Provided({ children }: Readonly<{ children: ReactNode }>) {
    return <IconLibraryProvider library={library}>{children}</IconLibraryProvider>;
  };

function Named({ name }: Readonly<{ name: string }>) {
  const drawn = useHasGlyph();
  return drawn(name) ? <Icon name={name} /> : <span>unknown</span>;
}

it('fetches the rest of the glyphs for the first name it lacks, and shows nothing until then', async () => {
  const arrivals: ((glyphs: Record<string, unknown>) => void)[] = [];
  const loadGlyphs = vi.fn(
    () => new Promise<Record<string, unknown>>((resolve) => arrivals.push(resolve)),
  );
  const library = createIconLibrary({
    glyphs: { IconHeart: () => <span>heart</span> },
    loadGlyphs,
  });
  const icon = render(<Named name="heart" />, { wrapper: provided(library) });
  expect(loadGlyphs).not.toHaveBeenCalled();

  icon.rerender(<Named name="late" />);
  const waiting = icon.container.querySelector('svg');
  await vi.waitFor(() => expect(loadGlyphs).toHaveBeenCalledOnce());
  arrivals[0]?.({ IconLate: () => <span>late</span> });
  await act(() => library.load());

  expect(loadGlyphs).toHaveBeenCalledOnce();
  expect(waiting && declared(waiting, 'opacity')).toBe('0');
  expect(icon.container.textContent).toBe('late');

  icon.rerender(<Named name="never" />);
  expect(icon.container.textContent).toBe('unknown');
});

it('takes any name while the glyphs may still come, and only the ones that came after', async () => {
  const library = createIconLibrary({ loadGlyphs: async () => ({ IconLate: () => null }) });
  const { result } = renderHook(() => useHasGlyph(), { wrapper: provided(library) });
  expect(result.current('late')).toBe(true);

  await act(() => library.load());

  expect(result.current('late')).toBe(true);
  expect(result.current('never')).toBe(false);
});
