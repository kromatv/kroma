// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPage, phone, resetPhone } from './title-screen.fixture';

const create = vi.hoisted(() => vi.fn<(report: unknown) => Promise<unknown>>());

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('expo-router', async () => (await import('./title-screen.fixture')).routerStub);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', async () => (await import('./title-screen.fixture')).i18nStub);
vi.mock('#mobile/lib/session', () => ({ useClient: () => ({ reports: { create } }) }));

const { default: ReportRoute } = await import('../app/(app)/report/[id]');

const opened = () =>
  openPage(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <ReportRoute />
    </KitProvider>,
  );

const send = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'report.submit' }));
    await Promise.resolve();
  });
};

beforeEach(() => {
  resetPhone();
  create.mockReset().mockResolvedValue({});
  Object.assign(phone, { params: { id: 'i1', kind: 'episode', title: 'Heat' } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('reporting a problem on a title', () => {
  it('leads home when it names no title', () => {
    Object.assign(phone, { params: {} });

    opened();

    expect(screen.getByText('sent to /')).toBeTruthy();
  });

  it('names the title it is about', () => {
    opened();

    expect(screen.getByText('Heat')).toBeTruthy();
  });

  it('offers every kind of problem, each with what it covers', () => {
    opened();

    const kinds = screen.getAllByText(/^report\.category\.\w+(?<!Hint)$/);
    expect(kinds.map((kind) => kind.textContent)).toEqual([
      'report.category.metadata',
      'report.category.video',
      'report.category.audio',
      'report.category.subtitles',
      'report.category.other',
    ]);
    expect(screen.getAllByText(/^report\.category\.\w+Hint$/)).toHaveLength(5);
  });

  it('sends nothing until a kind of problem is picked', async () => {
    opened();

    await send();

    expect(create).not.toHaveBeenCalled();
  });

  it('sends the problem picked with what the viewer wrote', async () => {
    opened();
    fireEvent.click(screen.getByText('report.category.audio'));
    fireEvent.change(screen.getByPlaceholderText('report.messagePlaceholder'), {
      target: { value: '  Out of sync ' },
    });

    await send();

    expect(create).toHaveBeenCalledWith({
      subjectKind: 'episode',
      subjectId: 'i1',
      category: 'audio',
      message: 'Out of sync',
    });
  });

  it('reports a film when the address names no kind, with no message left empty', async () => {
    Object.assign(phone, { params: { id: 'i1' } });
    opened();
    fireEvent.click(screen.getByText('report.category.other'));

    await send();

    expect(create).toHaveBeenCalledWith({
      subjectKind: 'movie',
      subjectId: 'i1',
      category: 'other',
      message: null,
    });
  });

  it('thanks the viewer, then goes back', async () => {
    vi.useFakeTimers();
    opened();
    fireEvent.click(screen.getByText('report.category.video'));

    await send();

    expect(screen.getByText('report.sent')).toBeTruthy();
    expect(phone.router.back).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1400);
    });
    expect(phone.router.back).toHaveBeenCalledOnce();
  });

  it('says it was not sent, and lets the viewer send it again', async () => {
    create.mockRejectedValueOnce(new Error('down'));
    opened();
    fireEvent.click(screen.getByText('report.category.video'));
    await send();
    const said = screen.queryByText('report.failed');

    await send();

    expect(said).toBeTruthy();
    expect(screen.getByText('report.sent')).toBeTruthy();
  });
});
