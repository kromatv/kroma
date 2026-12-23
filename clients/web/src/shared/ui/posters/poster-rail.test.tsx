// @vitest-environment jsdom
import { Sidebar } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PosterRail } from './poster-rail.component';

afterEach(cleanup);

function railTile(): string {
  render(
    <Sidebar.Root>
      <PosterRail data={['Dune']} renderItem={(title) => <p>{title}</p>} />
    </Sidebar.Root>,
  );
  const box = screen.getByText('Dune').parentElement;
  if (!box) {
    throw new Error('the poster has no box in the rail');
  }
  return getComputedStyle(box).maxWidth;
}

describe('PosterRail', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('draws a poster a third of a phone wide, as the mobile app does', () => {
    windowWidth(390);

    expect(railTile()).toBe('111px');
  });

  it('keeps a poster at the card width on a wide screen', () => {
    windowWidth(1920);

    expect(railTile()).toBe('208px');
  });
});
