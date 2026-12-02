import { describe, it } from 'vitest';
import { checkEndpoint, type Endpoint } from '../../endpoints.fixture';
import { ItemId, ShowId } from '../media';
import { ModuleId } from '../modules';
import type { ContributedAction } from './schemas';

const findSubtitles: ContributedAction = {
  module: ModuleId.parse('tv.kroma.subtitles'),
  id: 'find-subtitles',
  slot: 'title.actions',
  label: 'Find subtitles',
};

describe('the module action endpoints', () => {
  it.each<Endpoint>([
    {
      name: 'actions',
      call: (c) => c.ui.actions(),
      method: 'GET',
      path: '/ui/actions',
    },
    {
      name: 'run on an episode',
      call: (c) => c.ui.run(findSubtitles, { kind: 'episode', id: ItemId.parse('e42') }),
      method: 'POST',
      path: '/ui/actions/tv.kroma.subtitles/find-subtitles',
      body: { slot: 'title.actions', kind: 'episode', id: 'e42' },
    },
    {
      name: 'run on a show',
      call: (c) => c.ui.run(findSubtitles, { kind: 'show', id: ShowId.parse('s7') }),
      method: 'POST',
      path: '/ui/actions/tv.kroma.subtitles/find-subtitles',
      body: { slot: 'title.actions', kind: 'show', id: 's7' },
    },
  ])('$name', checkEndpoint);
});
