// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { createCallable } from 'react-call';
import { afterEach, describe, expect, it } from 'vitest';
import { ReportPanel } from './report-panel.component';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { showOnTitlePage, titleServer } from '../title-stage.fixture';

const ReportDialog = createCallable(ReportPanel);

const SENT = {
  id: 'r1',
  subjectKind: 'episode',
  subjectId: 's1e1',
  subjectTitle: 'Dune',
  category: 'metadata',
  message: null,
  status: 'open',
  reportedBy: 'u1',
  reportedByName: 'alice',
  resolvedBy: null,
  resolvedAt: null,
  createdAt: 1,
  updatedAt: 1,
};

async function open() {
  await showOnTitlePage(<ReportDialog />);
  const seen = { closed: false };
  await act(async () => {
    void ReportDialog.call({
      subjectKind: 'episode',
      subjectId: 's1e1',
      subjectTitle: 'S01E01 · Pilot',
    }).then(() => {
      seen.closed = true;
    });
  });
  return seen;
}

const write = (text: string) =>
  fireEvent.change(screen.getByLabelText('Details (optional)'), { target: { value: text } });

const reportIn = (asked: ReturnType<typeof titleServer>) =>
  asked.find((one) => one.call === 'POST /reports')?.body;

const chosen = () =>
  screen
    .getAllByRole('radio')
    .filter((row) => row.getAttribute('aria-checked') === 'true')
    .map((row) => row.getAttribute('aria-label'));

afterEach(cleanup);

describe('reporting a problem', () => {
  it('names what the report is about, and starts on its information', async () => {
    titleServer();

    await open();

    expect(screen.getByRole('dialog', { name: 'S01E01 · Pilot' })).toBeTruthy();
    expect(chosen()).toEqual(['Incorrect information']);
  });

  it('files the problem picked with the details written', async () => {
    const asked = titleServer({ 'POST /reports': SENT });
    await open();

    await press('Audio problem', 'radio');
    const picked = chosen();
    write('  No sound after 10 min ');
    await press('Send report');

    expect(picked).toEqual(['Audio problem']);
    expect(reportIn(asked)).toEqual({
      subjectKind: 'episode',
      subjectId: 's1e1',
      category: 'audio',
      message: 'No sound after 10 min',
    });
    expect(screen.getByText('Thanks, your report has been sent.')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('sends no details when only spaces were written', async () => {
    const asked = titleServer({ 'POST /reports': SENT });
    await open();
    write('   ');

    await press('Send report');

    expect(reportIn(asked)).toEqual({
      subjectKind: 'episode',
      subjectId: 's1e1',
      category: 'metadata',
    });
  });

  it('cuts details longer than the server keeps', async () => {
    const asked = titleServer({ 'POST /reports': SENT });
    await open();
    write('x'.repeat(2500));

    await press('Send report');

    expect(reportIn(asked)).toMatchObject({ message: 'x'.repeat(2000) });
  });

  it('says why it was refused, and lets it be sent again', async () => {
    titleServer({ 'POST /reports': Response.json({ error: 'No such episode' }, { status: 404 }) });
    await open();
    write('No sound');

    await press('Send report');
    const refused = screen.queryByText('No such episode');
    titleServer({ 'POST /reports': SENT });
    await press('Send report');

    expect(refused).toBeTruthy();
    expect(screen.queryByText('No such episode')).toBeNull();
    expect(screen.getByText('Thanks, your report has been sent.')).toBeTruthy();
  });

  it.each(['Cancel', 'Close'])('can be left with %s', async (way) => {
    const asked = titleServer();
    const seen = await open();

    await press(way);

    expect(seen.closed).toBe(true);
    expect(reportIn(asked)).toBeUndefined();
  });
});
