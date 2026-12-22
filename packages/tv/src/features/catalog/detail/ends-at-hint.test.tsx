// @vitest-environment jsdom
import { I18nProvider } from '@kromatv/ui';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EndsAtHint } from './ends-at-hint.component';

type Title = Parameters<typeof EndsAtHint>[0]['title'];

function hint(title: Title) {
  render(
    onScreen(
      <I18nProvider locale="en">
        <EndsAtHint title={title} />
      </I18nProvider>,
    ),
  );
  return screen.queryByText(/^Ends at/);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 16, 20, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the end-time hint of a title page', () => {
  it('times a film by its file', () => {
    expect(hint({ durationMs: 90 * 60_000, metadata: { runtime: 120 } })?.textContent).toContain(
      '9:30',
    );
  });

  it('times a film whose file runs under a minute by the runtime its provider gave', () => {
    expect(hint({ durationMs: 12_000, metadata: { runtime: 120 } })?.textContent).toContain(
      '10:00',
    );
  });

  it('says nothing for a clip of a few seconds nobody gave a runtime for', () => {
    expect(hint({ durationMs: 12_000, metadata: null })).toBeNull();
  });

  it('says nothing before the title is known', () => {
    expect(hint(undefined)).toBeNull();
  });
});
