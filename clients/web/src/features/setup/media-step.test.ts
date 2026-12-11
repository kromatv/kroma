import { AdminLibrary } from '@kromatv/client/library';
import { expect, it } from 'vitest';
import { ownLibraries } from './media-step.component';

const library = ({ id, demo }: { id: string; demo: boolean }) =>
  AdminLibrary.parse({
    id,
    name: id,
    kind: 'film',
    folders: [`/media/${id}`],
    itemCount: 0,
    sizeBytes: 0,
    lastScan: null,
    autoScan: true,
    demo,
  });

it('does not count the demo libraries as an answer to where the media is', () => {
  const own = ownLibraries([
    library({ id: 'demo', demo: true }),
    library({ id: 'films', demo: false }),
  ]);

  expect(own.map((each) => each.id)).toEqual(['films']);
});
