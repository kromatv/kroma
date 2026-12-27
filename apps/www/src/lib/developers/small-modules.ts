import bedtime from '#site/assets/developers/bedtime.webp?url';
import diary from '#site/assets/developers/diary.webp?url';
import dim from '#site/assets/developers/dim.webp?url';
import next from '#site/assets/developers/next.webp?url';
import week from '#site/assets/developers/week.webp?url';
import { smallSource } from '#site/lib/developers/guides';
import { smallSourceOf } from '#site/lib/developers/scenes';
import type { Walk } from '#site/lib/developers/walk';
import { m } from '#site/paraglide/messages';

/** The smaller example modules, whole. */
export const SMALL_MODULES: readonly Walk[] = [
  {
    id: 'bedtime',
    label: m.dev_s_bedtime,
    body: m.dev_s_bedtime_body,
    whole: smallSource('bedtime'),
    picture: { src: bedtime, alt: m.dev_s_bedtime },
    sources: () => [smallSourceOf('bedtime', 'ui/src/bedtime-page.tsx')],
    notes: [
      { says: m.dev_s_bedtime_1, file: 0, marks: ['client.media.movieCards()'] },
      { says: m.dev_s_bedtime_2, file: 0, marks: ['films.data.filter', 'durationMs &&'] },
      { says: m.dev_s_bedtime_3, file: 0, marks: ['<PosterCard'] },
    ],
  },
  {
    id: 'diary',
    label: m.dev_s_diary,
    body: m.dev_s_diary_body,
    whole: smallSource('diary'),
    picture: { src: diary, alt: m.dev_s_diary },
    sources: () => [
      smallSourceOf('diary', 'server/src/lib.rs'),
      smallSourceOf('diary', 'ui/src/diary-page.tsx'),
      smallSourceOf('diary', 'migrations/0001_seen.sql'),
    ],
    notes: [
      { says: m.dev_s_diary_1, file: 0, marks: ['"viewing.ended"', 'async fn add'] },
      { says: m.dev_s_diary_2, file: 0, marks: ['WHERE user_id = ?1'] },
      { says: m.dev_s_diary_3, file: 0, marks: ['AND user_id = ?3', 'Error::not_found'] },
      { says: m.dev_s_diary_4, file: 1, marks: ['useWrite()', 'write.error'] },
    ],
  },
  {
    id: 'next',
    label: m.dev_s_next,
    body: m.dev_s_next_body,
    whole: smallSource('next'),
    picture: { src: next, alt: m.dev_s_next },
    sources: () => [
      smallSourceOf('next', 'server/src/lib.rs'),
      smallSourceOf('next', 'module.json', '"permissions"'),
    ],
    notes: [
      { says: m.dev_s_next_1, file: 0, marks: ['show: ActionCall', 'SELECT title FROM shows'] },
      { says: m.dev_s_next_2, file: 0, marks: ['found.status == 404'] },
      { says: m.dev_s_next_3, file: 0, marks: ['fn next_date'] },
      { says: m.dev_s_next_4, file: 1, marks: ['api.tvmaze.com'] },
    ],
  },
  {
    id: 'week',
    label: m.dev_s_week,
    body: m.dev_s_week_body,
    whole: smallSource('week'),
    picture: { src: week, alt: m.dev_s_week },
    sources: () => [
      smallSourceOf('week', 'server/src/lib.rs'),
      smallSourceOf('week', 'module.json', '"storage"'),
    ],
    notes: [
      { says: m.dev_s_week_1, file: 0, marks: ['"0 18 * * 5"'] },
      {
        says: m.dev_s_week_2,
        file: 0,
        marks: ['SELECT title', 'WHERE kind', 'AND datetime', 'ORDER BY added_at'],
      },
      { says: m.dev_s_week_3, file: 0, marks: ['.link('] },
      { says: m.dev_s_week_4, file: 1, marks: ['"read"'] },
    ],
  },
  {
    id: 'dim',
    label: m.dev_s_dim,
    body: m.dev_s_dim_body,
    whole: smallSource('dim'),
    picture: { src: dim, alt: m.dev_s_dim },
    sources: () => [
      smallSourceOf('dim', 'server/src/lib.rs'),
      smallSourceOf('dim', 'server/src/tests.rs'),
    ],
    notes: [
      { says: m.dev_s_dim_1, file: 0, marks: ['.on("viewing.'] },
      { says: m.dev_s_dim_2, file: 0, marks: ['home: bool', 'viewing.home'] },
      { says: m.dev_s_dim_3, file: 0, marks: ['.max_time(5)'] },
      { says: m.dev_s_dim_4, file: 1, marks: ['fn lamps()', 'FakeUpstream::local'] },
    ],
  },
];
