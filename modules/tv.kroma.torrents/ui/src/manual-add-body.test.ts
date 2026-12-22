import { describe, expect, it } from 'vitest';
import { targetNamedBy } from './grab-target';
import { manualAddBody } from './manual-add-body';
import { INSPECTED_EPISODE } from './manual-grab.fixture';
import { sourceFromLink, sourceFromTorrent } from './release-source';

const EPISODE = sourceFromTorrent(INSPECTED_EPISODE);
const LINK = sourceFromLink('magnet:?x', 'torrent');

describe('what a manual add asks for', () => {
  it('sends the release under the title it was settled on', () => {
    const target = { ...targetNamedBy(EPISODE), title: ' Severance ', tmdbId: 95396 };

    expect(manualAddBody(EPISODE, target, [203])).toEqual({
      magnetOrUrl: 'magnet:?xt=urn:btih:severance',
      protocol: 'torrent',
      releaseTitle: 'Severance.S02E03.1080p',
      kind: 'episode',
      title: 'Severance',
      year: 2022,
      season: 2,
      episode: 3,
      tmdbId: 95396,
      onlyFiles: [203],
      detailsUrl: null,
    });
  });

  it('leaves out the names nobody gave', () => {
    const target = { ...targetNamedBy(LINK), title: '  ' };

    expect(manualAddBody(LINK, target, null)).toMatchObject({
      releaseTitle: null,
      title: null,
      year: null,
      onlyFiles: null,
    });
  });
});
