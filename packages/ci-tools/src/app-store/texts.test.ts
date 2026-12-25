import { describe, expect, it } from 'vitest';
import { fakeEditor } from './asc.fixture';
import { openVersion, putSubtitle, putTexts } from './texts';

const version = (id: string, appVersionState: string) => ({
  id,
  attributes: { versionString: `${id}.0`, appVersionState },
});

const page = (id: string, locale: string) => ({ id, attributes: { locale } });

const texts = { description: 'd', keywords: 'k', promotionalText: 'p' };

describe('openVersion', () => {
  it('takes the version nobody submitted yet', async () => {
    const { asc } = fakeEditor({
      'apps/a/appStoreVersions?filter[platform]=TV_OS': [
        { data: [version('1', 'READY_FOR_DISTRIBUTION'), version('2', 'PREPARE_FOR_SUBMISSION')] },
      ],
    });

    expect(await openVersion(asc, 'a', 'tvos')).toEqual({ id: '2', name: '2.0' });
  });

  it('is null while Apple reviews the only one', async () => {
    const { asc } = fakeEditor({
      'apps/a/appStoreVersions?filter[platform]=IOS': [{ data: [version('1', 'IN_REVIEW')] }],
    });

    expect(await openVersion(asc, 'a', 'ios')).toBeNull();
  });
});

describe('putTexts', () => {
  const pages = { data: [page('p-en', 'en-US'), page('p-fr', 'fr-FR')] };

  it('changes the page that is there', async () => {
    const { asc, changes } = fakeEditor({ 'appStoreVersions/v/': [pages] });

    expect(await putTexts(asc, 'v', { locale: 'fr-FR', texts })).toBe('p-fr');
    expect(changes).toEqual([
      [
        'PATCH',
        'appStoreVersionLocalizations/p-fr',
        { data: { type: 'appStoreVersionLocalizations', id: 'p-fr', attributes: texts } },
      ],
    ]);
  });

  it('adds a language the page does not have', async () => {
    const { asc, changes } = fakeEditor({
      'appStoreVersions/v/': [pages],
      '+appStoreVersionLocalizations': [{ data: page('p-de', 'de-DE') }],
    });

    expect(await putTexts(asc, 'v', { locale: 'de-DE', texts })).toBe('p-de');
    expect(changes).toEqual([
      [
        'CREATE',
        'appStoreVersionLocalizations',
        {
          data: {
            type: 'appStoreVersionLocalizations',
            attributes: { locale: 'de-DE', ...texts },
            relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: 'v' } } },
          },
        },
      ],
    ]);
  });
});

describe('putSubtitle', () => {
  const infos = {
    data: [
      { id: 'live', attributes: { state: 'READY_FOR_DISTRIBUTION' } },
      { id: 'open', attributes: { state: 'PREPARE_FOR_SUBMISSION' } },
    ],
  };

  it('writes the line on the page open for changes', async () => {
    const { asc, changes } = fakeEditor({
      'apps/a/appInfos': [infos],
      'appInfos/open/appInfoLocalizations': [{ data: [page('i-en', 'en-US')] }],
    });

    expect(await putSubtitle(asc, 'a', { locale: 'en-US', subtitle: 'Every screen.' })).toBe(true);
    expect(changes).toEqual([
      [
        'PATCH',
        'appInfoLocalizations/i-en',
        {
          data: {
            type: 'appInfoLocalizations',
            id: 'i-en',
            attributes: { subtitle: 'Every screen.' },
          },
        },
      ],
    ]);
  });

  it('changes nothing without an open page or without that language', async () => {
    const closed = fakeEditor({ 'apps/a/appInfos': [{ data: infos.data.slice(0, 1) }] });
    const other = fakeEditor({
      'apps/a/appInfos': [infos],
      'appInfos/open/appInfoLocalizations': [{ data: [page('i-en', 'en-US')] }],
    });
    const line = { locale: 'fr-FR', subtitle: 'Tous vos écrans.' };

    expect(await putSubtitle(closed.asc, 'a', line)).toBe(false);
    expect(await putSubtitle(other.asc, 'a', line)).toBe(false);
    expect([...closed.changes, ...other.changes]).toEqual([]);
  });
});
