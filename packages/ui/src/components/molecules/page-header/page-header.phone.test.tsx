// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { rowHolding, windowWidth } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { PageHeader, type PageHeaderActionProps } from './page-header.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
  windowWidth(0);
});

function libraries(add: () => void, action: Partial<PageHeaderActionProps> = {}) {
  render(
    <PageHeader.Root>
      <Text>KROMA</Text>
      <PageHeader.Title>Libraries</PageHeader.Title>
      <PageHeader.Subtitle>3 folders watched</PageHeader.Subtitle>
      <PageHeader.Actions>
        <PageHeader.Action icon="plus" label="Add" onPress={add} {...action} />
      </PageHeader.Actions>
    </PageHeader.Root>,
  );
}

function follows(earlier: Element, later: Element): boolean {
  return (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

describe('a page header on a phone', () => {
  it('keeps the action beside the title and the subtitle under both', () => {
    windowWidth(390);

    libraries(vi.fn());

    const add = screen.getByLabelText('Add');
    expect(follows(screen.getByRole('heading'), add)).toBe(true);
    expect(follows(add, screen.getByText('3 folders watched'))).toBe(true);
    expect(rowHolding(add, '3 folders watched')).toBeNull();
    expect(rowHolding(add, 'Libraries')).not.toBeNull();
  });

  it('leaves what was written before the title over it', () => {
    windowWidth(390);

    libraries(vi.fn());

    expect(follows(screen.getByText('KROMA'), screen.getByRole('heading'))).toBe(true);
    expect(rowHolding(screen.getByText('KROMA'), 'Libraries')).toBeNull();
  });

  it('opens with whatever stands in for a title', () => {
    windowWidth(390);

    render(
      <PageHeader.Root>
        <PageHeader.Back label="Modules" onPress={vi.fn()} />
        <Text>Loading</Text>
      </PageHeader.Root>,
    );

    expect(rowHolding(screen.getByLabelText('Modules'), 'Loading')).not.toBeNull();
  });
});

describe('PageHeader.Action', () => {
  it('is its glyph alone on a phone, and still says its name', () => {
    const add = vi.fn();
    windowWidth(390);

    libraries(add);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByRole('button', { name: 'Add' }).textContent).toBe('');
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('shows its words where there is room', () => {
    windowWidth(1024);

    libraries(vi.fn());

    expect(screen.getByRole('button', { name: 'Add' }).textContent).toBe('Add');
  });

  it('spins in place of its glyph and takes no press while the work runs', () => {
    const add = vi.fn();
    windowWidth(390);

    libraries(add, { loading: true });
    fireEvent.click(screen.getByLabelText('Add'));

    expect(screen.getByLabelText('Add').querySelector('.tabler-icon-plus')).toBeNull();
    expect(add).not.toHaveBeenCalled();
  });
});
