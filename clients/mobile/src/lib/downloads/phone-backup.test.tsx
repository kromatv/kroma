import { beforeEach, describe, expect, it } from 'vitest';
import {
  backup,
  downloading,
  finishes,
  mounted,
  owned,
  resetDownloads,
  store,
} from './downloads.fixture';

const PREVIEWS = {
  url: 'sb.img',
  interval: 10,
  tileW: 160,
  tileH: 90,
  cols: 1,
  rows: 1,
  count: 1,
  duration: 10,
};

beforeEach(resetDownloads);

describe('the phone’s backup', () => {
  it('is spared the downloads an earlier build made, with their subtitles and previews', async () => {
    store.readIndex.mockResolvedValue([
      {
        ...owned('a', 'u1'),
        subs: [{ index: 0, language: 'fre', path: 'file:///docs/a.e0.vtt' }],
        storyboard: { manifest: PREVIEWS, spritePath: 'file:///docs/a.sb.img' },
      },
    ]);

    await mounted();

    expect(backup.leaveOutOfBackup).toHaveBeenCalledExactlyOnceWith([
      'file:///docs/a.mp4',
      'file:///docs/a.e0.vtt',
      'file:///docs/a.sb.img',
    ]);
  });

  it('is spared a title as soon as it is downloaded', async () => {
    await downloading('b');

    await finishes('b');

    expect(backup.leaveOutOfBackup).toHaveBeenLastCalledWith(['file:///docs/b.mp4']);
  });

  it('is not spoken of while nothing is downloaded', async () => {
    await mounted();

    expect(backup.leaveOutOfBackup).not.toHaveBeenCalled();
  });
});
