import type { User } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import type { Translate } from '@kromatv/i18n';
import { buildTitleView, type TitleInput } from './title-view';

const t: Translate = (key: string, vars?: Record<string, unknown>) =>
  vars ? `${key}:${Object.values(vars).join(',')}` : key;

const idOf = (x: object) => ('id' in x && typeof x.id === 'string' ? x.id : '');

const client = fakeClient({
  media: {
    artwork: {
      posterFor: (m) => `poster:${m.id}`,
      backdropFor: (m) => (idOf(m) === 'nobd' ? null : `bd:${idOf(m)}`),
      showPosterFor: (s) => `spos:${s.id}`,
      resolve: (url) => (url ? `art:${url}` : null),
      logoFor: ({ metadata }) => (metadata?.logoUrl ? `logo:${metadata.logoUrl}` : null),
      themeFor: (s) => `theme:${idOf(s)}`,
    },
  },
});

export const requester = { permissions: ['requests.create'] } as unknown as User;
export const viewer = { permissions: ['playback'] } as unknown as User;

export const build = (input: TitleInput, user: User | null = null) =>
  buildTitleView({ client, t, user }, input);
