import type {
  IndexerDefinitionDetailView,
  IndexerDefinitionSettingView,
  IndexerView,
  SaveIndexerBody,
} from './api.gen';
import { optionalText } from './optional-text';
import { type Ranking, rankingFrom, rankingOf } from './ranking';

type BuiltinStart = Readonly<{
  baseUrl: string;
  ranking: Ranking;
  kept: readonly string[];
}>;

const NEW_RANKING: Ranking = { cats: '2000, 5000', priority: '0' };

/** Whether a definition's setting is a field the form shows, an `info` one being text only. */
export function isFormField(setting: IndexerDefinitionSettingView): boolean {
  return !setting.kind.startsWith('info');
}

/** The form's first values: the indexer's when it edits one, else the definition's first link. */
export function startingFrom(
  detail: IndexerDefinitionDetailView,
  indexer: IndexerView | null,
): BuiltinStart {
  if (!indexer) {
    return { baseUrl: detail.links[0] ?? '', ranking: NEW_RANKING, kept: [] };
  }
  return {
    baseUrl: indexer.url,
    ranking: rankingFrom(indexer),
    kept: indexer.configuredSettings,
  };
}

/** What the form saves, before the definition's id and name join it. */
export function bodyOf(form: {
  baseUrl: string;
  ranking: Ranking;
  settings: Record<string, string>;
}): SaveIndexerBody {
  return {
    url: optionalText(form.baseUrl),
    ...rankingOf(form.ranking),
    kind: 'builtin',
    settings: form.settings,
  };
}

/** Each field's default, a checkbox without one being off and any other field empty. */
export function defaultsOf(detail: IndexerDefinitionDetailView): Record<string, string> {
  return Object.fromEntries(
    detail.settings.filter(isFormField).map((s) => [s.name, s.default ?? emptyValueOf(s.kind)]),
  );
}

function emptyValueOf(kind: string): string {
  return kind === 'checkbox' ? 'false' : '';
}
