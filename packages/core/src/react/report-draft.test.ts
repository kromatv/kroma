// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import type { ReportCategory } from '@kromatv/client/reports';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLeaveOnceSent, useReportDraft } from './report-draft.hook';

const create = vi.fn();
const client = fakeClient({ reports: { create } });
const subject = { subjectKind: 'show' as const, subjectId: 's1' };
const leave = vi.fn();

const write = (category?: ReportCategory) =>
  renderHook(() => {
    const draft = useReportDraft({ client, subject, failed: 'Not sent', category });
    useLeaveOnceSent(draft, 1000, leave);
    return draft;
  });

beforeEach(() => {
  create.mockReset().mockResolvedValue({});
});

describe('a report on a title', () => {
  it('goes nowhere before its kind is picked', async () => {
    const { result } = write();

    await act(async () => result.current.send());

    expect(create).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ category: null, message: '', phase: 'writing' });
  });

  it.each([
    ['the words without the spaces around them', ' Too dark ', 'Too dark'],
    ['no words when only spaces were written', '  ', null],
    ['no more words than the server keeps', 'x'.repeat(2001), 'x'.repeat(2000)],
  ])('carries %s', async (_, typed, message) => {
    const { result } = write();
    act(() => {
      result.current.setCategory('video');
      result.current.setMessage(typed);
    });

    await act(async () => result.current.send());

    expect(create).toHaveBeenCalledWith({ ...subject, category: 'video', message });
  });

  it('is sent once while the server has not answered', () => {
    create.mockReturnValue(new Promise(() => undefined));
    const { result } = write('audio');
    act(() => result.current.send());

    act(() => result.current.send());

    expect(result.current.phase).toBe('sending');
    expect(create).toHaveBeenCalledOnce();
  });

  it.each([
    [
      'the reason of the server',
      new KromaApiError(404, 'POST /reports', { error: 'No such title' }),
      'No such title',
    ],
    ['that it failed when no reason was given', new TypeError('offline'), 'Not sent'],
  ])('goes back to being written when refused, with %s', async (_, refusal, said) => {
    create.mockRejectedValueOnce(refusal);
    const { result } = write('audio');

    await act(async () => result.current.send());
    const refused = { ...result.current };
    await act(async () => result.current.send());

    expect(refused).toMatchObject({ phase: 'writing', error: said });
    expect(result.current).toMatchObject({ phase: 'sent', error: null });
  });
});

describe('the page a report was written on', () => {
  beforeEach(() => vi.useFakeTimers());

  it('is left a moment after the server took it', async () => {
    const { result } = write('audio');
    await act(async () => result.current.send());

    vi.advanceTimersByTime(999);
    const early = leave.mock.calls.length;
    vi.advanceTimersByTime(1);

    expect(early).toBe(0);
    expect(leave).toHaveBeenCalledOnce();
  });

  it('leaves the next page alone when the viewer went back first', async () => {
    const { result, unmount } = write('audio');
    await act(async () => result.current.send());

    unmount();
    vi.advanceTimersByTime(1000);

    expect(leave).not.toHaveBeenCalled();
  });

  it('stays when the server refused it', async () => {
    create.mockRejectedValue(new Error('down'));
    const { result } = write('audio');
    await act(async () => result.current.send());

    vi.advanceTimersByTime(1000);

    expect(leave).not.toHaveBeenCalled();
  });
});
