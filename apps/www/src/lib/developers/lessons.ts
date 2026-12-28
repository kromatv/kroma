import { sourceOf } from '#site/lib/developers/scenes';
import type { Walk } from '#site/lib/developers/walk';
import { m } from '#site/paraglide/messages';

/** The example module, built one piece at a time. */
export const LESSONS: readonly Walk[] = [
  {
    id: 'data',
    label: m.dev_l_data,
    body: m.dev_l_data_body,
    guide: 'storage.md',
    sources: () => [
      sourceOf('migrations/0001_kept.sql'),
      sourceOf('server/src/lib.rs'),
      sourceOf('server/src/kept.rs'),
    ],
    notes: [
      { says: m.dev_l_data_1, file: 0, marks: ['CREATE TABLE'] },
      { says: m.dev_l_data_2, file: 1, marks: ['fn schema', 'kroma::migrations!'] },
      { says: m.dev_l_data_3, file: 2, marks: ['ctx.store().all'] },
      {
        says: m.dev_l_data_4,
        file: 2,
        marks: ['pub struct Kept', 'pub item_id', 'pub title', 'pub kept_by'],
      },
    ],
  },
  {
    id: 'route',
    label: m.dev_l_route,
    body: m.dev_l_route_body,
    guide: 'routes.md',
    sources: () => [
      sourceOf('server/src/kept.rs', 'pub async fn keep'),
      sourceOf('server/src/lib.rs', 'fn routes'),
    ],
    notes: [
      { says: m.dev_l_route_1, file: 0, marks: ['#[kroma::post("/keep")]'] },
      { says: m.dev_l_route_2, file: 0, marks: ['user: User,'] },
      { says: m.dev_l_route_3, file: 0, marks: ['film: ActionCall'] },
      { says: m.dev_l_route_4, file: 0, marks: ['Ok(ActionResult::notice'] },
      { says: m.dev_l_route_5, file: 1, marks: ['kept::keep'] },
    ],
  },
  {
    id: 'menu',
    label: m.dev_l_menu,
    body: m.dev_l_menu_body,
    guide: 'actions.md',
    sources: () => [sourceOf('module.json', '"title.actions"'), sourceOf('locales/en.json')],
    notes: [
      { says: m.dev_l_menu_1, file: 0, marks: ['"label"'] },
      { says: m.dev_l_menu_2, file: 0, marks: ['"icon"'] },
      { says: m.dev_l_menu_3, file: 0, marks: ['"kind"'] },
      { says: m.dev_l_menu_4, file: 0, marks: ['"call"'] },
    ],
  },
  {
    id: 'page',
    label: m.dev_l_page,
    body: m.dev_l_page_body,
    guide: 'frontend.md',
    sources: () => [
      sourceOf('ui/src/module.tsx'),
      sourceOf('ui/src/tonight-page.tsx'),
      sourceOf('ui/src/api.gen.ts'),
    ],
    notes: [
      { says: m.dev_l_page_1, file: 0, marks: ["path: 'tonight'"] },
      { says: m.dev_l_page_2, file: 1, marks: ['useList()'] },
      {
        says: m.dev_l_page_3,
        file: 1,
        marks: ['films.length === 0', '<EmptyState', '</EmptyState'],
      },
      { says: m.dev_l_page_4, file: 1, marks: ['remove.run'] },
    ],
  },
  {
    id: 'job',
    label: m.dev_l_job,
    body: m.dev_l_job_body,
    guide: 'jobs-and-events.md',
    sources: () => [
      sourceOf('server/src/lib.rs', 'fn jobs'),
      sourceOf('server/src/evening.rs', 'pub async fn pick('),
    ],
    notes: [
      { says: m.dev_l_job_1, file: 0, marks: ['Jobs::new().cron'] },
      { says: m.dev_l_job_2, file: 1, marks: ['ORDER BY random()'] },
      { says: m.dev_l_job_3, file: 1, marks: ['return Ok(())'] },
    ],
  },
  {
    id: 'tell',
    label: m.dev_l_tell,
    body: m.dev_l_tell_body,
    guide: 'notifications.md',
    sources: () => [
      sourceOf('server/src/evening.rs', 'pub async fn pick('),
      sourceOf('module.json', '"notifications"'),
    ],
    notes: [
      { says: m.dev_l_tell_1, file: 0, marks: ['NotificationSpec::declared'] },
      { says: m.dev_l_tell_2, file: 0, marks: ['.param('] },
      { says: m.dev_l_tell_3, file: 0, marks: ['ActionVerb::Watch'] },
      { says: m.dev_l_tell_4, file: 0, marks: ['Audience::Everyone'] },
    ],
  },
  {
    id: 'settings',
    label: m.dev_l_settings,
    body: m.dev_l_settings_body,
    guide: 'settings.md',
    sources: () => [
      sourceOf('module.json', '"config"'),
      sourceOf('server/src/settings.rs'),
      sourceOf('server/src/row.rs'),
    ],
    notes: [
      { says: m.dev_l_settings_1, file: 0, marks: ['"default"'] },
      { says: m.dev_l_settings_2, file: 0, marks: ['"secret"'] },
      { says: m.dev_l_settings_3, file: 1, marks: ['pub minutes', 'pub webhook'] },
      { says: m.dev_l_settings_4, file: 2, marks: ['ctx.settings()'] },
    ],
  },
  {
    id: 'event',
    label: m.dev_l_event,
    body: m.dev_l_event_body,
    guide: 'jobs-and-events.md',
    sources: () => [sourceOf('server/src/lib.rs', 'fn events'), sourceOf('server/src/evening.rs')],
    notes: [
      { says: m.dev_l_event_1, file: 0, marks: ['viewing.ended'] },
      { says: m.dev_l_event_2, file: 1, marks: ['pub struct Viewing', 'item_id: String'] },
      { says: m.dev_l_event_3, file: 1, marks: ['DELETE FROM kept'] },
    ],
  },
  {
    id: 'row',
    label: m.dev_l_row,
    body: m.dev_l_row_body,
    guide: 'home-rows.md',
    sources: () => [sourceOf('server/src/row.rs'), sourceOf('module.json')],
    notes: [
      { says: m.dev_l_row_1, file: 0, marks: ['async fn rows'] },
      { says: m.dev_l_row_2, file: 0, marks: ['ids: shorter_than'] },
      { says: m.dev_l_row_3, file: 0, marks: ['ctx.db()'] },
      { says: m.dev_l_row_4, file: 1, marks: ['home-row'] },
      { says: m.dev_l_row_5, file: 1, marks: ['"items.'] },
    ],
  },
  {
    id: 'call',
    label: m.dev_l_call,
    body: m.dev_l_call_body,
    guide: 'reference.md',
    sources: () => [sourceOf('server/src/webhook.rs'), sourceOf('module.json', '"permissions"')],
    notes: [
      { says: m.dev_l_call_1, file: 0, marks: ['kroma::blocking'] },
      { says: m.dev_l_call_2, file: 0, marks: ['.purpose('] },
      { says: m.dev_l_call_3, file: 1, marks: ['"purpose"', '"to"'] },
    ],
  },
  {
    id: 'words',
    label: m.dev_l_words,
    body: m.dev_l_words_body,
    guide: 'strings.md',
    sources: () => [
      sourceOf('locales/en.json'),
      sourceOf('locales/fr.json'),
      sourceOf('ui/src/tonight-page.tsx'),
    ],
    notes: [
      { says: m.dev_l_words_1, file: 0, marks: ['"page.keptBy"'] },
      { says: m.dev_l_words_2, file: 1, marks: ['"page.keptBy"'] },
      { says: m.dev_l_words_3, file: 2, marks: ["t('page.title')"] },
    ],
  },
];
