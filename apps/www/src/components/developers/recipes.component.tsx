import { type Pick, Picker } from '#site/components/developers/picker.component';
import { Section } from '#site/components/section.component';
import { sourceOf } from '#site/lib/developers/scenes';
import { m } from '#site/paraglide/messages';

type Recipe = Omit<Pick, 'label' | 'body'> & { label: () => string; body: () => string };

const RECIPES: readonly Recipe[] = [
  {
    id: 'data',
    label: m.dev_recipe_data,
    body: m.dev_recipe_data_body,
    guide: 'storage.md',
    sources: () => [
      sourceOf('migrations/0001_kept.sql'),
      sourceOf('server/src/kept.rs', 'pub async fn list'),
      sourceOf('server/src/lib.rs'),
    ],
  },
  {
    id: 'library',
    label: m.dev_recipe_library,
    body: m.dev_recipe_library_body,
    guide: 'storage.md',
    sources: () => [
      sourceOf('server/src/row.rs', 'pub async fn shorter_than'),
      sourceOf('module.json', '"storage"'),
    ],
  },
  {
    id: 'time',
    label: m.dev_recipe_time,
    body: m.dev_recipe_time_body,
    guide: 'jobs-and-events.md',
    sources: () => [
      sourceOf('server/src/lib.rs', 'fn jobs'),
      sourceOf('server/src/evening.rs', 'pub async fn pick_with'),
    ],
  },
  {
    id: 'event',
    label: m.dev_recipe_event,
    body: m.dev_recipe_event_body,
    guide: 'jobs-and-events.md',
    sources: () => [
      sourceOf('server/src/evening.rs', 'pub async fn watched'),
      sourceOf('server/src/lib.rs', 'fn events'),
    ],
  },
  {
    id: 'call',
    label: m.dev_recipe_call,
    body: m.dev_recipe_call_body,
    guide: 'reference.md',
    sources: () => [sourceOf('server/src/webhook.rs'), sourceOf('module.json', '"permissions"')],
  },
  {
    id: 'page',
    label: m.dev_recipe_page,
    body: m.dev_recipe_page_body,
    guide: 'frontend.md',
    sources: () => [
      sourceOf('ui/src/TonightPage.tsx'),
      sourceOf('ui/src/api.gen.ts', 'export function useRemove'),
      sourceOf('server/src/kept.rs', 'pub async fn remove'),
    ],
  },
  {
    id: 'words',
    label: m.dev_recipe_words,
    body: m.dev_recipe_words_body,
    guide: 'strings.md',
    sources: () => [sourceOf('locales/en.json'), sourceOf('locales/fr.json')],
  },
  {
    id: 'who',
    label: m.dev_recipe_who,
    body: m.dev_recipe_who_body,
    guide: 'routes.md',
    sources: () => [
      sourceOf('server/src/kept.rs', 'pub async fn keep'),
      sourceOf('server/src/tests.rs', 'async fn nobody_keeps_a_film_without_an_account'),
    ],
  },
];

const pickOf = (recipe: Recipe): Pick => ({
  ...recipe,
  label: recipe.label(),
  body: recipe.body(),
});

/** What most modules need, one thing at a time. */
export function Recipes() {
  return (
    <Section id="examples" title={m.dev_examples_title()} lead={m.dev_examples_lead()}>
      <Picker label={m.dev_examples_title()} picks={RECIPES.map(pickOf)} />
    </Section>
  );
}
