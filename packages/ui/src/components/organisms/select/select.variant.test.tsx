// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createInputTestHost } from '#ui/testing-input';
import { Select, selectTriggerVariants } from './select.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const SIZES = ['sm', 'md', 'tv'] as const;

describe('a plain trigger', () => {
  it('draws neither the well nor the edge of a field', () => {
    const root = selectTriggerVariants({ variant: 'plain' }).root;

    expect(root.backgroundColor).toBe('transparent');
    expect(root.borderColor).toBe('transparent');
  });

  it('washes under a cursor, so it still reads as something to press', () => {
    const hovered = selectTriggerVariants({ variant: 'plain' }, { hover: true }).root;

    expect(hovered.backgroundColor).not.toBe('transparent');
  });

  it('stands exactly as tall as the field it replaces', () => {
    for (const size of SIZES) {
      const plain = selectTriggerVariants({ variant: 'plain', size }).root;
      const field = selectTriggerVariants({ variant: 'field', size }).root;

      expect(plain.minHeight).toBe(field.minHeight);
      expect(plain.borderWidth).toBe(field.borderWidth);
    }
  });

  it('takes none of its own reach from the row it stands in', () => {
    for (const size of SIZES) {
      const plain = selectTriggerVariants({ variant: 'plain', size }).root;

      expect(Number(plain.marginTop) + Number(plain.paddingTop)).toBe(0);
      expect(Number(plain.marginBottom) + Number(plain.paddingBottom)).toBe(0);
    }
  });

  it('reads its pick in a quieter ink than a field does', () => {
    const plain = selectTriggerVariants({ variant: 'plain', filled: true }).ink;
    const field = selectTriggerVariants({ variant: 'field', filled: true }).ink;

    expect(plain.color).not.toBe(field.color);
  });

  it('opens the same options and names its pick to assistive tech', () => {
    render(
      <Select.Root label="Quality" defaultValue="auto">
        <Select.Trigger variant="plain" />
        <Select.Item value="auto">Auto</Select.Item>
        <Select.Item value="hd">1080p</Select.Item>
      </Select.Root>,
    );

    fireEvent.click(screen.getByRole('combobox'));

    expect(screen.getByRole('combobox').getAttribute('aria-label')).toBe('Quality: Auto');
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['Auto', '1080p']);
  });
});
