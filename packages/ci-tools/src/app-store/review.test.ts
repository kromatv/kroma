import { describe, expect, it, vi } from 'vitest';
import { fakeEditor } from './asc.fixture';
import { attachBuild, processedBuild, sendForReview, sentBuild } from './review';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));

const page = { app: 'a', platform: 'tvos' } as const;
const wanted = { version: '1.2.3', build: '70' };

const build = (processingState: string) => ({
  data: [{ id: 'b', attributes: { processingState } }],
});

const item = (id: string | null) => ({
  relationships: { appStoreVersion: { data: id === null ? null : { id } } },
});

const soon = () => Date.now() + 60_000;

const uploads = (...sent: [build: string, state: string][]) => ({
  'apps/a/buildUploads?': [
    {
      data: sent.map(([cfBundleVersion, state]) => ({
        attributes: { cfBundleVersion, state: { state } },
      })),
    },
  ],
});

describe('sentBuild', () => {
  it('is the build the run sent', async () => {
    const { asc } = fakeEditor(
      uploads(['80', 'COMPLETE'], ['70', 'PROCESSING'], ['60', 'COMPLETE']),
    );

    expect(await sentBuild(asc, page, wanted)).toEqual({ version: '1.2.3', build: '70' });
  });

  it('is the last one sent before the run when the run sent none', async () => {
    const { asc } = fakeEditor(uploads(['80', 'COMPLETE'], ['60', 'COMPLETE'], ['50', 'COMPLETE']));

    expect(await sentBuild(asc, page, wanted)).toEqual({ version: '1.2.3', build: '60' });
  });

  it('compares the numbers, not their text', async () => {
    const { asc } = fakeEditor(uploads(['100', 'COMPLETE'], ['9', 'COMPLETE']));

    expect((await sentBuild(asc, page, wanted)).build).toBe('9');
  });

  it('never goes back past a build Apple refused', async () => {
    const { asc } = fakeEditor(uploads(['60', 'FAILED'], ['50', 'COMPLETE']));

    await expect(sentBuild(asc, page, wanted)).rejects.toThrow(
      'Apple refused TV_OS build 60: no reason given',
    );
  });

  it('says so when no build of the version was sent by then', async () => {
    const { asc } = fakeEditor(uploads(['80', 'COMPLETE']));

    await expect(sentBuild(asc, page, wanted)).rejects.toThrow(
      'Apple has no build of 1.2.3 (tvos) up to 70',
    );
  });
});

describe('processedBuild', () => {
  it('waits until Apple has the build and has processed it', async () => {
    const { asc } = fakeEditor({
      'builds?': [{ data: [] }, build('PROCESSING'), build('VALID')],
    });
    const asked = vi.spyOn(asc, 'get');

    expect(await processedBuild(asc, page, { wanted, deadline: soon() })).toBe('b');
    expect(asked).toHaveBeenCalledTimes(3);
    expect(Object.fromEntries(new URLSearchParams(asked.mock.calls[0]?.[0].split('?')[1]))).toEqual(
      {
        'filter[app]': 'a',
        'filter[preReleaseVersion.platform]': 'TV_OS',
        'filter[preReleaseVersion.version]': '1.2.3',
        'filter[version]': '70',
        limit: '1',
      },
    );
  });

  it.each([['FAILED'], ['INVALID']])('gives up at once on a build that is %s', async (state) => {
    const { asc } = fakeEditor({ 'builds?': [build(state)] });

    await expect(processedBuild(asc, page, { wanted, deadline: soon() })).rejects.toThrow(
      `build 70 of 1.2.3 (tvos) is ${state}`,
    );
  });

  it('gives up at the deadline on a build that never came', async () => {
    const { asc } = fakeEditor({ 'builds?': [{ data: [] }, build('VALID')] });
    vi.spyOn(Date, 'now').mockReturnValue(1000);

    await expect(processedBuild(asc, page, { wanted, deadline: 1000 })).rejects.toThrow(
      'build 70 of 1.2.3 (tvos) is not there',
    );
  });
});

describe('attachBuild', () => {
  it('makes the build the one of the version', async () => {
    const { asc, changes } = fakeEditor({});

    await attachBuild(asc, 'v', 'b');

    expect(changes).toEqual([
      ['PATCH', 'appStoreVersions/v/relationships/build', { data: { type: 'builds', id: 'b' } }],
    ]);
  });
});

describe('sendForReview', () => {
  const DRAFTS =
    'reviewSubmissions?filter[app]=a&filter[platform]=TV_OS&filter[state]=READY_FOR_REVIEW';

  const submitted = [
    'PATCH',
    'reviewSubmissions/s',
    { data: { type: 'reviewSubmissions', id: 's', attributes: { submitted: true } } },
  ];

  it('opens a submission, puts the version in it and sends it', async () => {
    const { asc, changes } = fakeEditor({
      [DRAFTS]: [{ data: [] }],
      '+reviewSubmissions': [{ data: { id: 's' } }],
      'reviewSubmissions/s/items': [{ data: [] }],
    });

    await sendForReview(asc, page, 'v');

    expect(changes).toEqual([
      [
        'CREATE',
        'reviewSubmissions',
        {
          data: {
            type: 'reviewSubmissions',
            attributes: { platform: 'TV_OS' },
            relationships: { app: { data: { type: 'apps', id: 'a' } } },
          },
        },
      ],
      [
        'POST',
        'reviewSubmissionItems',
        {
          data: {
            type: 'reviewSubmissionItems',
            relationships: {
              reviewSubmission: { data: { type: 'reviewSubmissions', id: 's' } },
              appStoreVersion: { data: { type: 'appStoreVersions', id: 'v' } },
            },
          },
        },
      ],
      submitted,
    ]);
  });

  it('sends the submission that waits when it already holds the version', async () => {
    const { asc, changes } = fakeEditor({
      [DRAFTS]: [{ data: [{ id: 's' }] }],
      'reviewSubmissions/s/items': [{ data: [{ relationships: {} }, item(null), item('v')] }],
    });

    await sendForReview(asc, page, 'v');

    expect(changes).toEqual([submitted]);
  });

  it('adds the version to the submission that waits with something else', async () => {
    const { asc, changes } = fakeEditor({
      [DRAFTS]: [{ data: [{ id: 's' }] }],
      'reviewSubmissions/s/items': [{ data: [item('other')] }],
    });

    await sendForReview(asc, page, 'v');

    expect(changes.map(([verb, path]) => `${verb} ${path}`)).toEqual([
      'POST reviewSubmissionItems',
      'PATCH reviewSubmissions/s',
    ]);
  });
});
