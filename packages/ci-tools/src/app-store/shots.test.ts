import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeEditor } from './asc.fixture';
import type { Shot } from './listing';
import { putShots } from './shots';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));

const PHONE = 'APP_IPHONE_67';

const shot = (name: string): Shot => ({ name, bytes: Buffer.from(`${name}!`), md5: `md5-${name}` });

const set = (id: string, screenshotDisplayType: string) => ({
  id,
  attributes: { screenshotDisplayType },
});

const there = (name: string, state = 'COMPLETE') => ({
  id: `old-${name}`,
  attributes: {
    fileName: name,
    sourceFileChecksum: `md5-${name}`,
    assetDeliveryState: { state },
  },
});

const reserved = (id: string, length: number) => ({
  data: {
    id,
    attributes: {
      uploadOperations: [
        {
          method: 'PUT',
          url: `https://upload.test/${id}/1`,
          length: 1,
          offset: 0,
          requestHeaders: [{ name: 'content-type', value: 'image/jpeg' }],
        },
        {
          method: 'PUT',
          url: `https://upload.test/${id}/2`,
          length: length - 1,
          offset: 1,
          requestHeaders: [],
        },
      ],
    },
  },
});

const accepting = () =>
  vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 200 }));

const refusing = async () => new Response(null, { status: 403 });

afterEach(() => {
  vi.mocked(delay).mockClear();
});

describe('putShots', () => {
  it('leaves pictures the store already has, in the same order', async () => {
    const { asc, changes } = fakeEditor({
      'appStoreVersionLocalizations/page/': [{ data: [set('s1', PHONE)] }],
      'appScreenshotSets/s1/': [{ data: [there('a'), there('b')] }],
    });

    const sent = await putShots(asc, 'page', {
      wanted: new Map([[PHONE, [shot('a'), shot('b')]]]),
    });

    expect(sent).toBe(0);
    expect(changes).toEqual([]);
  });

  it('replaces the old pictures, part by part, and says when each one is whole', async () => {
    const { asc, changes } = fakeEditor({
      'appStoreVersionLocalizations/page/': [{ data: [set('s1', PHONE)] }],
      'appScreenshotSets/s1/': [
        { data: [there('b'), there('a')] },
        { data: [there('a', 'UPLOAD_COMPLETE'), there('b')] },
        { data: [there('a'), there('b')] },
      ],
      '+appScreenshots': [reserved('n1', 2), reserved('n2', 2)],
    });
    const upload = accepting();

    const sent = await putShots(asc, 'page', {
      wanted: new Map([[PHONE, [shot('a'), shot('b')]]]),
      upload,
    });

    expect(sent).toBe(2);
    expect(changes.map(([verb, path]) => `${verb} ${path}`)).toEqual([
      'DELETE appScreenshots/old-b',
      'DELETE appScreenshots/old-a',
      'CREATE appScreenshots',
      'PATCH appScreenshots/n1',
      'CREATE appScreenshots',
      'PATCH appScreenshots/n2',
    ]);
    expect(changes[2]?.[2]).toEqual({
      data: {
        type: 'appScreenshots',
        attributes: { fileName: 'a', fileSize: 2 },
        relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: 's1' } } },
      },
    });
    expect(changes[3]?.[2]).toEqual({
      data: {
        type: 'appScreenshots',
        id: 'n1',
        attributes: { uploaded: true, sourceFileChecksum: 'md5-a' },
      },
    });
    expect(upload.mock.calls.slice(0, 2)).toEqual([
      [
        'https://upload.test/n1/1',
        {
          method: 'PUT',
          headers: [['content-type', 'image/jpeg']],
          body: new Uint8Array(Buffer.from('a')),
        },
      ],
      [
        'https://upload.test/n1/2',
        { method: 'PUT', headers: [], body: new Uint8Array(Buffer.from('!')) },
      ],
    ]);
    expect(delay).toHaveBeenCalledTimes(1);
  });

  it('makes the display the page lacks and removes the one nobody wants', async () => {
    const { asc, changes } = fakeEditor({
      'appStoreVersionLocalizations/page/': [{ data: [set('small', 'APP_IPHONE_61')] }],
      '+appScreenshotSets': [{ data: set('s2', PHONE) }],
      'appScreenshotSets/s2/': [{ data: [] }, { data: [there('a')] }],
      '+appScreenshots': [reserved('n1', 2)],
    });

    const sent = await putShots(asc, 'page', {
      wanted: new Map([[PHONE, [shot('a')]]]),
      upload: accepting(),
    });

    expect(sent).toBe(1);
    expect(changes.slice(0, 2)).toEqual([
      ['DELETE', 'appScreenshotSets/small'],
      [
        'CREATE',
        'appScreenshotSets',
        {
          data: {
            type: 'appScreenshotSets',
            attributes: { screenshotDisplayType: PHONE },
            relationships: {
              appStoreVersionLocalization: {
                data: { type: 'appStoreVersionLocalizations', id: 'page' },
              },
            },
          },
        },
      ],
    ]);
  });

  it('stops when a part is refused, before it calls the picture whole', async () => {
    const { asc, changes } = fakeEditor({
      'appStoreVersionLocalizations/page/': [{ data: [set('s1', PHONE)] }],
      'appScreenshotSets/s1/': [{ data: [] }],
      '+appScreenshots': [reserved('n1', 2)],
    });

    await expect(
      putShots(asc, 'page', { wanted: new Map([[PHONE, [shot('a')]]]), upload: refusing }),
    ).rejects.toThrow('Apple refused a part of a: 403');
    expect(changes.map(([verb]) => verb)).toEqual(['CREATE']);
  });

  it('names a picture Apple could not read', async () => {
    const { asc } = fakeEditor({
      'appStoreVersionLocalizations/page/': [{ data: [set('s1', PHONE)] }],
      'appScreenshotSets/s1/': [{ data: [] }, { data: [there('a', 'FAILED')] }],
      '+appScreenshots': [reserved('n1', 2)],
    });

    await expect(
      putShots(asc, 'page', {
        wanted: new Map([[PHONE, [shot('a')]]]),
        upload: accepting(),
      }),
    ).rejects.toThrow('Apple could not read a');
  });

  it('stops waiting for Apple after two minutes', async () => {
    const { asc } = fakeEditor({
      'appStoreVersionLocalizations/page/': [{ data: [set('s1', PHONE)] }],
      'appScreenshotSets/s1/': [{ data: [] }, { data: [there('a', 'UPLOAD_COMPLETE')] }],
      '+appScreenshots': [reserved('n1', 2)],
    });

    const sent = await putShots(asc, 'page', {
      wanted: new Map([[PHONE, [shot('a')]]]),
      upload: accepting(),
    });

    expect(sent).toBe(1);
    expect(delay).toHaveBeenCalledTimes(30);
  });
});
