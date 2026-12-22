// @vitest-environment jsdom
import { declared } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type IndexerAnswer, IndexerReportStrip, nothingAnswered } from './indexer-report';
import { onStage } from './stage.fixture';

const answer = (name: string, over: Partial<IndexerAnswer> = {}): IndexerAnswer => ({
  id: name,
  name,
  found: 0,
  error: null,
  elapsedMs: 120,
  ...over,
});

const DOWN = answer('Down', { error: 'timed out' });

describe('the report of the indexers', () => {
  it('takes no room before any was asked', () => {
    onStage(<IndexerReportStrip indexers={[]} />);

    expect(document.body.textContent).toBe('');
  });

  it('says what each one found', () => {
    onStage(<IndexerReportStrip indexers={[answer('Prowl', { found: 12 }), answer('Empty')]} />);

    const found = screen.getByText('acq.indexerFound {"count":12}');
    const none = screen.getByText('acq.indexerFound {"count":0}');
    expect(declared(found, 'color')).not.toBe(declared(none, 'color'));
    expect(screen.queryByText(/requests\.indexersFailed/)).toBeNull();
  });

  it('says which are down, and how many of them', () => {
    onStage(<IndexerReportStrip indexers={[answer('Prowl', { found: 12 }), DOWN]} />);

    expect(screen.getByText('requests.indexerDown')).toBeTruthy();
    expect(screen.getByText('requests.indexersFailed {"count":1,"total":2}')).toBeTruthy();
  });
});

describe('nothingAnswered', () => {
  it('is true only when every indexer failed', () => {
    expect(nothingAnswered([DOWN])).toBe(true);
    expect(nothingAnswered([DOWN, answer('Prowl')])).toBe(false);
    expect(nothingAnswered([])).toBe(false);
  });
});
