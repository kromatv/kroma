// @vitest-environment jsdom
import { KitProvider } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Polled, type PolledState } from '#admin/shared/page/poll-status.component';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

const show = (poll: PolledState<string>) =>
  render(
    <ConsoleStage>
      <KitProvider>
        <Polled poll={poll} waiting="on its way">
          {(title) => `${title} is here`}
        </Polled>
      </KitProvider>
    </ConsoleStage>,
  );

const REFUSED = { failed: true, error: new Error('offline') };

afterEach(cleanup);

describe('Polled', () => {
  it('waits for the first answer', () => {
    show({ data: null, failed: false, error: null });

    expect(screen.getByText('on its way')).toBeDefined();
    expect(screen.queryByText(/is here/)).toBeNull();
  });

  it('draws the answer, an empty one too', () => {
    const { container } = show({ data: '', failed: false, error: null });

    expect(container.textContent).toBe(' is here');
  });

  it('says a first read failed instead of waiting for ever', () => {
    const { container } = show({ data: null, ...REFUSED });

    expect(container.textContent).not.toMatch(/on its way|is here/);
    expect(container.textContent).not.toBe('');
  });

  it('keeps the last answer under what failed since', () => {
    const { container } = show({ data: 'Solaris', ...REFUSED });

    expect(container.textContent).toMatch(/.+Solaris is here$/);
  });
});
