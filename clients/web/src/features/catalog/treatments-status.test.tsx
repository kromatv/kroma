// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { TreatmentsCue } from './treatments-status.component';

afterEach(cleanup);

it.each([
  ['nothing once every treatment is settled', ['done', 'missing'], 0],
  ['a glyph while one is under way', ['done', 'pending'], 1],
  ['a glyph when one failed', ['running', 'failed'], 1],
])('shows %s', (_, statuses, glyphs) => {
  const treatments = statuses.map((status, n) => ({ key: `t${n}`, status }));

  render(
    <I18nProvider locale="en">
      <KitProvider>
        <div data-testid="cue">
          <TreatmentsCue treatments={treatments} />
        </div>
      </KitProvider>
    </I18nProvider>,
  );

  expect(screen.getByTestId('cue').childElementCount).toBe(glyphs);
});
