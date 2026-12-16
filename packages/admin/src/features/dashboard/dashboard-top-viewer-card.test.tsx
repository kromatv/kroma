// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import type { TopUser } from '@kromatv/client/admin';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { TopViewerCard } from '#admin/features/dashboard/dashboard-top-viewer-card.component';

afterEach(cleanup);

const viewer = (fields: Partial<TopUser> = {}): TopUser => ({
  username: 'maxime',
  userId: UserId.parse('u-7'),
  plays: 12,
  watchedMs: 3_600_000,
  filmsMs: 1_200_000,
  tvMs: 2_400_000,
  ...fields,
});

function stage(user: TopUser) {
  render(
    <ConsoleStage>
      <TopViewerCard user={user} />
    </ConsoleStage>,
  );
}

const card = () => screen.getByRole('link');

describe('a top viewer card', () => {
  it('names the member it would open the history of', () => {
    stage(viewer());

    expect(card().getAttribute('aria-label')).toBe('See playback history · maxime');
  });

  it('is a real anchor to every play that member made, not only the window the panel shows', () => {
    stage(viewer());

    expect(card().tagName).toBe('A');
    expect(card().getAttribute('href')).toBe('/admin/history?user=u-7');
  });

  it('reads the play count and the time watched at rest', () => {
    stage(viewer());

    expect(screen.getByText('12 plays')).toBeTruthy();
  });

  it('offers the history in place of the totals while the pointer rests on it', () => {
    stage(viewer());

    fireEvent.pointerEnter(card());

    expect(screen.getByText('See playback history')).toBeTruthy();
    expect(screen.queryByText('12 plays')).toBeNull();
  });

  it('makes the same offer to a keyboard, so a tab stop does not look like its neighbours', () => {
    stage(viewer());

    fireEvent.focus(card());

    expect(screen.getByText('See playback history')).toBeTruthy();
    expect(screen.queryByText('12 plays')).toBeNull();
  });

  it('keeps the member and the breakdown in place under the offer', () => {
    stage(viewer());

    fireEvent.pointerEnter(card());

    expect(screen.getByText('maxime')).toBeTruthy();
    expect(screen.getByText('TV')).toBeTruthy();
  });

  it('stays a plain card for a play recorded against no account', () => {
    stage(viewer({ userId: null }));

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('maxime')).toBeTruthy();
  });
});
