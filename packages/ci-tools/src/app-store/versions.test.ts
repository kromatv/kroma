import { describe, expect, it } from 'vitest';
import { fakeEditor } from './asc.fixture';
import { openVersion, prepareVersion } from './versions';

const version = (id: string, versionString: string, appVersionState: string) => ({
  id,
  attributes: { versionString, appVersionState },
});

const LIST = 'apps/a/appStoreVersions?filter[platform]=';
const page = { app: 'a', platform: 'ios' } as const;

const listing = (...data: ReturnType<typeof version>[]) =>
  fakeEditor({
    [`${LIST}IOS`]: [{ data }],
    '+appStoreVersions': [{ data: version('new', '1.2.3', 'PREPARE_FOR_SUBMISSION') }],
  });

describe('openVersion', () => {
  it('takes the version nobody submitted yet', async () => {
    const { asc } = fakeEditor({
      [`${LIST}TV_OS`]: [
        {
          data: [
            version('1', '1.0', 'READY_FOR_DISTRIBUTION'),
            version('2', '2.0', 'PREPARE_FOR_SUBMISSION'),
          ],
        },
      ],
    });

    expect(await openVersion(asc, { app: 'a', platform: 'tvos' })).toEqual({
      id: '2',
      name: '2.0',
      state: 'PREPARE_FOR_SUBMISSION',
    });
  });

  it('is null while Apple reviews the only one', async () => {
    const { asc } = listing(version('1', '1.0', 'IN_REVIEW'));

    expect(await openVersion(asc, page)).toBeNull();
  });
});

describe('prepareVersion', () => {
  it('names the open version of an app that was never on the store', async () => {
    const { asc, changes } = listing(version('1', '1.0', 'PREPARE_FOR_SUBMISSION'));

    expect(await prepareVersion(asc, page, '1.2.3')).toEqual({
      version: { id: '1', name: '1.2.3', state: 'PREPARE_FOR_SUBMISSION' },
      update: false,
    });
    expect(changes).toEqual([
      [
        'PATCH',
        'appStoreVersions/1',
        {
          data: {
            type: 'appStoreVersions',
            id: '1',
            attributes: { versionString: '1.2.3', releaseType: 'AFTER_APPROVAL' },
          },
        },
      ],
    ]);
  });

  it('makes a new version once the last one is public', async () => {
    const { asc, changes } = listing(
      version('2', '1.2.2', 'READY_FOR_DISTRIBUTION'),
      version('1', '1.2.1', 'REPLACED_WITH_NEW_VERSION'),
    );

    expect(await prepareVersion(asc, page, '1.2.3')).toEqual({
      version: { id: 'new', name: '1.2.3', state: 'PREPARE_FOR_SUBMISSION' },
      update: true,
    });
    expect(changes).toEqual([
      [
        'CREATE',
        'appStoreVersions',
        {
          data: {
            type: 'appStoreVersions',
            attributes: {
              platform: 'IOS',
              versionString: '1.2.3',
              releaseType: 'AFTER_APPROVAL',
            },
            relationships: { app: { data: { type: 'apps', id: 'a' } } },
          },
        },
      ],
    ]);
  });

  it('leaves the version alone when Apple already has it', async () => {
    const { asc, changes } = listing(version('3', '1.2.3', 'WAITING_FOR_REVIEW'));

    expect(await prepareVersion(asc, page, '1.2.3')).toEqual({
      version: { id: '3', name: '1.2.3', state: 'WAITING_FOR_REVIEW' },
      update: false,
    });
    expect(changes).toEqual([]);
  });
});
