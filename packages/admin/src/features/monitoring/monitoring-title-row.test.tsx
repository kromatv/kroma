// @vitest-environment jsdom
import type { LibraryTitle } from '@kromatv/client/monitoring';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { MANAGER } from '#admin/features/monitoring/monitoring.fixture';
import { LibraryRow } from '#admin/features/monitoring/monitoring-title-row.component';

const FILM: LibraryTitle = {
  kind: 'movie',
  tmdbId: 603,
  localId: null,
  title: 'The Matrix',
  year: 1999,
  posterUrl: null,
  addedAt: null,
  onDisk: 0,
  seasonCount: 0,
  sizeBytes: 0,
  monitored: true,
  monitoredUnits: 1,
  available: 0,
  missing: 0,
  grabbed: 0,
  airStatus: null,
  nextAirDate: null,
};

function rowOf(over: Partial<LibraryTitle> = {}) {
  render(
    <LibraryRow
      row={{ ...FILM, ...over }}
      columns={{ counts: true, extras: false, airing: false, search: false }}
      selecting={false}
      selected={false}
      saving={false}
      onFollow={vi.fn()}
      onSelect={vi.fn()}
    />,
    {
      wrapper: ({ children }) => (
        <ConsoleStage client={answeringClient({})} user={MANAGER}>
          {children}
        </ConsoleStage>
      ),
    },
  );
}

describe('a followed film in the library list', () => {
  it('is not complete while it has no file and is not released', () => {
    rowOf();

    expect(screen.getByText('Not out yet')).toBeTruthy();
    expect(screen.queryByText('Complete')).toBeNull();
  });

  it.each([
    [{ available: 1, onDisk: 1 }, 'Complete'],
    [{ missing: 1 }, '1 missing'],
    [{ grabbed: 1 }, '1 on the way'],
  ])('says where it stands: %o', (counts, said) => {
    rowOf(counts);

    expect(screen.getByText(said)).toBeTruthy();
  });
});

describe('a title nobody follows', () => {
  it('says nothing of what it lacks', () => {
    rowOf({ monitored: false, monitoredUnits: 0, onDisk: 1 });

    expect(screen.queryByText('Complete')).toBeNull();
    expect(screen.queryByText('Not out yet')).toBeNull();
  });
});
