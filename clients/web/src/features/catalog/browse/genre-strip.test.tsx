// @vitest-environment jsdom

import type { GenreCount } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GenreStrip } from './genre-strip.component';

const { clearPressGuard, render } = createInputTestHost();

const GENRES: GenreCount[] = Array.from({ length: 12 }, (_, at) => ({
  slug: `genre-${at}`,
  name: `Genre ${at}`,
  count: 12 - at,
}));

const scrolled = vi.fn();

beforeEach(() => {
  Element.prototype.scrollIntoView = scrolled;
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  cleanup();
  clearPressGuard();
});

function strip(genre?: string) {
  const onGenre = vi.fn();
  render(
    <I18nProvider locale="en">
      <GenreStrip genres={GENRES} genre={genre} onGenre={onGenre} />
    </I18nProvider>,
  );
  return onGenre;
}

const chips = () => screen.getAllByRole('button').map((chip) => chip.textContent);

describe('GenreStrip', () => {
  it('carries All and the head of the genre list', () => {
    strip();

    expect(chips()).toHaveLength(11);
    expect(chips()[0]).toBe('All');
    expect(chips()).not.toContain('Genre 11');
  });

  it('adds the picked genre when it sits past the head', () => {
    strip('genre-11');

    expect(chips().at(-1)).toBe('Genre 11');
  });

  it('picks a genre, and lets it go when pressed again', () => {
    const pick = strip();
    fireEvent.click(screen.getByRole('button', { name: 'Genre 2' }));
    cleanup();
    clearPressGuard();
    const release = strip('genre-2');

    fireEvent.click(screen.getByRole('button', { name: 'Genre 2' }));

    expect(pick).toHaveBeenCalledWith('genre-2');
    expect(release).toHaveBeenCalledWith(undefined);
  });

  it('brings the picked chip into sight', () => {
    strip('genre-5');

    expect(scrolled).toHaveBeenCalled();
  });
});
