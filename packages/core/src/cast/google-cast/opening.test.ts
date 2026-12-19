import { User } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { openingChoice } from './opening';
import { castItem } from './testing';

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
  const user = User.parse({
    id: 'u1',
    email: 'viewer@kroma.test',
    username: 'viewer',
    audioLanguage,
    subtitleLanguage,
    permissions: [],
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });
  return fakeClient({ accounts: { me: () => Promise.resolve({ user }) } });
}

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
