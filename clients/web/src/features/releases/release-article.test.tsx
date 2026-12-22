// @vitest-environment jsdom

import type { Release } from '@kromatv/client/releases';
import { onScreen, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ReleaseArticle } from './release-article.component';
import { highlight, pictured, release } from './release.fixture';

const show = (over: Partial<Release>) =>
  render(onScreen(<ReleaseArticle release={release(over)} />));

const lineOf = (title: string, neighbour = title) => rowHolding(screen.getByText(title), neighbour);

beforeEach(() => windowWidth(1280));
afterEach(cleanup);

describe('the notes of a release', () => {
  it('opens on the version, its day and what it counts', () => {
    show({ date: '2026-09-13', highlights: [highlight('Rooms')], fixed: ['One', 'Two'] });

    expect(screen.getByRole('heading', { name: 'KROMA 0.1.39' })).toBeTruthy();
    expect(screen.getByText('September 13, 2026')).toBeTruthy();
    expect(screen.getByText('1 new feature · 2 fixes')).toBeTruthy();
  });

  it('shows the version alone when the release has no day and no notes', () => {
    const { container } = show({});

    expect(container.textContent).toBe('KROMA 0.1.39');
  });

  it('says what the owner has to do, each step on its line', () => {
    show({ action: ['Back up the database', 'Restart the server'] });

    expect(screen.getByText('Action required')).toBeTruthy();
    expect(screen.getByText('Back up the database')).toBeTruthy();
    expect(screen.getByText('Restart the server')).toBeTruthy();
  });

  it('lists the fixes, then what concerns the owner of the server', () => {
    const { container } = show({ fixed: ['Subtitles stay in time'], owner: ['A new port'] });

    expect(container.textContent).toMatch(
      /Fixed.*Subtitles stay in time.*For the server owner.*A new port/,
    );
  });
});

describe('the highlights of a release', () => {
  it('shows the picture of a highlight, described for who cannot see it', () => {
    show({ highlights: [pictured('Rooms')] });

    expect(screen.getByAltText('Rooms').getAttribute('src')).toBe(
      'https://example.test/Rooms.webp',
    );
    expect(screen.getByText('Rooms, in one paragraph.')).toBeTruthy();
  });

  it('heads the grid with a first highlight that has a picture', () => {
    show({ highlights: [pictured('Rooms'), highlight('Calls'), highlight('Casting')] });

    expect(lineOf('Rooms')).toBeNull();
    expect(lineOf('Calls', 'Casting')).not.toBeNull();
  });

  it('leaves the other half of a wide line empty beside a lone highlight', () => {
    show({ highlights: [highlight('Rooms')] });

    expect(lineOf('Rooms')?.children).toHaveLength(2);
  });

  it('stacks the highlights on a phone', () => {
    windowWidth(390);

    show({ highlights: [highlight('Rooms'), highlight('Calls')] });

    expect(lineOf('Rooms', 'Calls')).toBeNull();
    expect(lineOf('Rooms')?.children).toHaveLength(1);
  });
});
