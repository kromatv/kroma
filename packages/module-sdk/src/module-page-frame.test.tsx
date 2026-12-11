// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import { Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { ModulePageFrame } from './module-page-frame.component';

afterEach(cleanup);

function pageAnswering(answer: { error: unknown }) {
  return function Page() {
    if (answer.error) {
      throw answer.error;
    }
    return <Text>the page</Text>;
  };
}

function show(Page: () => ReactNode) {
  render(
    onScreen(
      <ModulePageFrame moduleId="tv.kroma.notes">
        <Page />
      </ModulePageFrame>,
    ),
  );
}

it('renders the page of the module it frames', () => {
  show(() => <Text>the page</Text>);

  expect(screen.getByText('the page')).toBeTruthy();
});

it('shows the failure of a page whose data did not answer, and renders it again on retry', () => {
  const answer: { error: unknown } = { error: new KromaApiError(500, 'boom') };
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  show(pageAnswering(answer));
  answer.error = null;

  act(() => screen.getByText('Try again').click());

  expect(screen.getByText('the page')).toBeTruthy();
});

it('shows the access-denied panel when a route refused the account', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);

  show(pageAnswering({ error: new KromaApiError(403, 'forbidden') }));

  expect(screen.getByText('Access denied')).toBeTruthy();
});
