import { RequestId, type RequestLedgerView } from '@kromatv/client/requests';
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen } from '@testing-library/react';
import { ledgerEpisode, requestLedger } from './request-ledger.fixture';
import { RequestSearchPanel } from './request-search-panel.component';
import { onStage } from './stage.fixture';

const REQUEST = RequestId.parse('r1');

export interface Opening {
  kind?: 'movie' | 'show';
  ledger?: RequestLedgerView | Error;
  answers?: Answers;
}

/** Opens the search panel of request `r1`, for Shogun, whose first season holds
 *  two episodes. */
export function openPanel({ kind = 'show', ledger = requestLedger(), answers = {} }: Opening = {}) {
  return onStage(<RequestSearchPanel requestId={REQUEST} kind={kind} title="Shogun" canGrab />, {
    'GET /requests/r1/ledger': ledger,
    'GET /requests/r1/ledger/1': { season: 1, episodes: [ledgerEpisode(1), ledgerEpisode(2)] },
    ...answers,
  });
}

/** {@link openPanel}, once the episodes of its first season are listed. */
export async function openShow(opening: Opening = {}) {
  const stage = openPanel(opening);
  await screen.findByText('Part 1');
  return stage;
}

export const seasonChip = (season: number, counts = '0/10') =>
  screen.getByRole('button', { name: `content.seasonShort {"number":${season}} · ${counts}` });

export const routesOf = (stage: ReturnType<typeof onStage>) =>
  stage.requests.map((sent) => sent.route);
