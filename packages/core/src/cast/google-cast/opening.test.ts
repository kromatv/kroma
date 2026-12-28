import { ItemId } from '@kromatv/client/media';
import { fakeClient, signedInUser } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { fetchItem, openingChoice } from './opening';
import { castClient, castItem } from './testing';

const bilingual = castItem({
  audioTracks: [
    { index: 1, codec: 'aac', channels: 2, language: 'eng', default: true },
    { index: 2, codec: 'aac', channels: 2, language: 'fre', default: false },
  ],
  subtitles: [
    { language: 'eng', codec: 'subrip' },
    { language: 'fre', codec: 'hdmv_pgs_subtitle' },
    { language: 'fre', codec: 'subrip' },
  ],
});

function account(audioLanguage: string | null, subtitleLanguage: string | null) {
  const user = signedInUser({ audioLanguage, subtitleLanguage });
  return fakeClient({ accounts: { me: () => Promise.resolve({ user }) } });
}

describe('the title to cast', () => {
  it('is gone once the catalog holds it no more', async () => {
    const found = await fetchItem(castClient([]), ItemId.parse('it1'));

    expect(found).toBe('cast.titleGone');
  });
});

describe('the tracks a cast opens on', () => {
  it('opens on the account languages, skipping a subtitle the TV cannot draw', async () => {
    const choice = await openingChoice(account('fr', 'fr'), bilingual);

    expect(choice).toEqual({ audioIndex: 2, subtitleIndex: 2 });
  });

  it('keeps the default audio and no subtitle when the account names neither', async () => {
    const choice = await openingChoice(account(null, null), bilingual);

    expect(choice).toEqual({ audioIndex: 1, subtitleIndex: null });
  });

  it('opens on the defaults when the account cannot be read', async () => {
    const choice = await openingChoice(fakeClient(), bilingual);

    expect(choice).toEqual({ audioIndex: 1, subtitleIndex: null });
  });
});
