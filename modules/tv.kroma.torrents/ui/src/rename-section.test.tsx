// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { OrganizePlan } from './api.gen';
import { open, press } from './module-stage.fixture';
import NamingPage from './naming-page.component';

const NAMING = {
  templates: {
    case: 'default',
    movieFolder: '',
    movieFile: '',
    seriesFolder: '',
    seasonFolder: '',
    episodeFile: '',
  },
  sample: { movie: '', episode: '' },
};

function planOf(count: number): OrganizePlan {
  return {
    totalFiles: 300,
    matching: 300 - count,
    moves: Array.from({ length: count }, (_, at) => ({
      from: `old/${at}.mkv`,
      to: `new/${at}.mkv`,
      kind: 'movie',
      title: `Film ${at}`,
    })),
  };
}

function section(answers = {}) {
  return open(<NamingPage />, {
    permissions: ['library.manage'],
    answers: { 'GET /organize/naming': NAMING, ...answers },
  });
}

afterEach(cleanup);

describe('the rename section', () => {
  it('lists every move of the plan, and what already matches', async () => {
    await section({ 'GET /organize/preview': planOf(2) });

    await press('naming.preview2');

    expect(
      screen.getByText('naming.planSummary {"moves":"2","matching":"298","total":"300"}'),
    ).toBeTruthy();
    expect(screen.getByText('old/0.mkv')).toBeTruthy();
    expect(screen.getByText('new/1.mkv')).toBeTruthy();
  });

  it('draws the first two hundred moves of a long plan, and applies them all', async () => {
    await section({ 'GET /organize/preview': planOf(201) });

    await press('naming.preview2');

    expect(screen.getByText('new/199.mkv')).toBeTruthy();
    expect(screen.queryByText('new/200.mkv')).toBeNull();
    expect(screen.getByLabelText('naming.apply {"n":"201"}')).toBeTruthy();
  });

  it('says every file already matches when there is nothing to move', async () => {
    await section({ 'GET /organize/preview': planOf(0) });

    await press('naming.preview2');

    expect(screen.getByText('naming.allMatch')).toBeTruthy();
    expect(screen.queryByLabelText('naming.apply {"n":"0"}')).toBeNull();
  });

  it('says why the plan could not be made', async () => {
    await section({ 'GET /organize/preview': new Error('library offline') });

    await press('naming.preview2');

    expect(screen.getByText('library offline')).toBeTruthy();
  });

  it('renames only once the person confirms, then reports the count', async () => {
    const host = await section({
      'GET /organize/preview': planOf(2),
      'POST /organize/apply': { moved: 1, failed: 1, errors: [] },
    });

    await press('naming.preview2');
    await press('naming.apply {"n":"2"}');
    const asked = host.requests.map(({ route }) => route);
    await press('naming.confirmApply');

    expect(asked).not.toContain('POST /organize/apply');
    expect(screen.getByText('naming.applied {"moved":"1","failed":"1"}')).toBeTruthy();
    expect(screen.queryByText('old/0.mkv')).toBeNull();
  });

  it('renames nothing when the person cancels', async () => {
    const host = await section({ 'GET /organize/preview': planOf(2) });

    await press('naming.preview2');
    await press('naming.apply {"n":"2"}');
    await press('common.cancel');

    expect(host.requests.map(({ route }) => route)).not.toContain('POST /organize/apply');
    expect(screen.getByText('old/0.mkv')).toBeTruthy();
  });

  it('keeps the plan and says why when the rename fails', async () => {
    await section({
      'GET /organize/preview': planOf(1),
      'POST /organize/apply': new Error('disk full'),
    });

    await press('naming.preview2');
    await press('naming.apply {"n":"1"}');
    await press('naming.confirmApply');

    expect(screen.getByText('disk full')).toBeTruthy();
    expect(screen.getByText('old/0.mkv')).toBeTruthy();
  });
});
