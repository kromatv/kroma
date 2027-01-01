import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeEditor } from './asc.fixture';
import { putPages, putSubtitles } from './pages';
import { attachBuild, processedBuild, sendForReview, sentBuild } from './review';
import { submitRelease } from './submit';
import { prepareVersion } from './versions';

vi.mock('../release/store-notes', () => ({
  storeNotes: vi.fn((_root: string, version: string, screen: string) => [
    { locale: 'en-US', text: `${version} on the ${screen}` },
  ]),
}));
vi.mock('./pages', () => ({
  FOLDERS: ['ios', 'tvos'],
  putPages: vi.fn(async () => []),
  putSubtitles: vi.fn(async () => []),
  readPages: vi.fn((_platform: string, news: unknown[]) => news),
}));
vi.mock('./review', () => ({
  attachBuild: vi.fn(async () => undefined),
  processedBuild: vi.fn(async (_asc: unknown, page: { platform: string }) => `b-${page.platform}`),
  sendForReview: vi.fn(async () => undefined),
  sentBuild: vi.fn(async (_asc: unknown, _page: unknown, release: unknown) => release),
}));
vi.mock('./versions', () => ({
  isEditable: (state: string) => state === 'PREPARE_FOR_SUBMISSION',
  prepareVersion: vi.fn(),
}));

const release = { version: '1.2.3', build: '70' };

const answer = (state: string, { update }: { update: boolean }) =>
  vi.mocked(prepareVersion).mockImplementation(async (_asc, page, name) => ({
    version: { id: `v-${page.platform}`, name, state },
    update,
  }));

const inState = (state: string) => answer(state, { update: true });

const submit = () => submitRelease(fakeEditor({}).asc, 'a', release);

afterEach(() => {
  vi.clearAllMocks();
});

describe('submitRelease', () => {
  it('fills in both pages, attaches the build and sends them to App Review', async () => {
    inState('PREPARE_FOR_SUBMISSION');

    const { rows, refused } = await submit();

    expect(rows).toEqual([
      '| ios | 1.2.3 (70) | sent to App Review |',
      '| tvos | 1.2.3 (70) | sent to App Review |',
    ]);
    expect(refused).toEqual([]);
    expect(putSubtitles).toHaveBeenCalledTimes(1);
    expect(vi.mocked(attachBuild).mock.calls.map((c) => c.slice(1))).toEqual([
      ['v-ios', 'b-ios'],
      ['v-tvos', 'b-tvos'],
    ]);
    expect(vi.mocked(sendForReview).mock.calls.map((c) => c[2])).toEqual(['v-ios', 'v-tvos']);
  });

  it('sends the build before the run when the run sent no app', async () => {
    inState('PREPARE_FOR_SUBMISSION');
    vi.mocked(sentBuild).mockResolvedValueOnce({ version: '1.2.3', build: '60' });

    expect((await submit()).rows).toEqual([
      '| ios | 1.2.3 (60) | sent to App Review |',
      '| tvos | 1.2.3 (70) | sent to App Review |',
    ]);
    expect(vi.mocked(processedBuild).mock.calls.map((c) => c[2].wanted.build)).toEqual([
      '60',
      '70',
    ]);
  });

  it('gives Apple 45 minutes to process a build', async () => {
    inState('PREPARE_FOR_SUBMISSION');
    vi.spyOn(Date, 'now').mockReturnValue(1000);

    await submit();

    expect(vi.mocked(processedBuild).mock.calls[0]?.[2].deadline).toBe(1000 + 45 * 60_000);
  });

  it('gives an update the news of its screen', async () => {
    inState('PREPARE_FOR_SUBMISSION');

    await submit();

    expect(vi.mocked(putPages).mock.calls.map((c) => c.slice(1))).toEqual([
      ['v-ios', [{ locale: 'en-US', text: '1.2.3 on the phone' }]],
      ['v-tvos', [{ locale: 'en-US', text: '1.2.3 on the tv' }]],
    ]);
  });

  it('sends no news with the first version, which Apple refuses there', async () => {
    answer('PREPARE_FOR_SUBMISSION', { update: false });

    await submit();

    expect(vi.mocked(putPages).mock.calls.map((c) => c.slice(1))).toEqual([
      ['v-ios', []],
      ['v-tvos', []],
    ]);
  });

  it('only sends a version that already waits in a submission', async () => {
    inState('READY_FOR_REVIEW');

    await submit();

    expect(sendForReview).toHaveBeenCalledTimes(2);
    expect(putPages).not.toHaveBeenCalled();
  });

  it('leaves a version Apple reviews alone', async () => {
    inState('IN_REVIEW');

    expect((await submit()).rows).toEqual([
      '| ios | 1.2.3 (70) | already there, IN_REVIEW |',
      '| tvos | 1.2.3 (70) | already there, IN_REVIEW |',
    ]);
    expect(sendForReview).not.toHaveBeenCalled();
  });

  it('sends the other platform when one is refused', async () => {
    inState('PREPARE_FOR_SUBMISSION');
    vi.mocked(processedBuild).mockRejectedValueOnce(new Error('build 70 is INVALID'));

    expect(await submit()).toEqual({
      rows: ['| tvos | 1.2.3 (70) | sent to App Review |'],
      refused: ['Error: build 70 is INVALID'],
    });
  });
});
