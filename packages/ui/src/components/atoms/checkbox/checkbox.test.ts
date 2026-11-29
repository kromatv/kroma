import { describe, expect, it } from 'vitest';
import { radioVariants } from '#ui/components/atoms/radio';
import { checkboxVariants } from './checkbox.component';

describe('the toggle fills under a cursor', () => {
  it('hovers a checked box up the amber ladder, never back to the wash', () => {
    expect(checkboxVariants({ checked: true }).root.backgroundColor).toBe('var(--kroma-accent)');
    expect(checkboxVariants({ checked: true }, { hover: true }).root.backgroundColor).toBe(
      'var(--kroma-accent-hover)',
    );
  });

  it('keeps the white wash for the unchecked hover', () => {
    expect(checkboxVariants({ checked: false }, { hover: true }).root.backgroundColor).toBe(
      'var(--kroma-tint-12)',
    );
  });

  it('treats the radio the same way', () => {
    expect(radioVariants({ checked: true }, { hover: true }).root.backgroundColor).toBe(
      'var(--kroma-accent-hover)',
    );
    expect(radioVariants({ checked: false }, { hover: true }).root.backgroundColor).toBe(
      'var(--kroma-tint-12)',
    );
  });
});

describe('an invalid control draws its edge in danger', () => {
  it('edges an invalid checkbox in danger, at rest and under a cursor', () => {
    expect(checkboxVariants({ invalid: true }).root.borderColor).toBe('var(--kroma-danger)');
    expect(checkboxVariants({ invalid: true }, { hover: true }).root.borderColor).toBe(
      'var(--kroma-danger)',
    );
  });

  it('keeps the danger edge on a checked box over its amber fill', () => {
    const root = checkboxVariants({ checked: true, invalid: true }).root;

    expect(root.backgroundColor).toBe('var(--kroma-accent)');
    expect(root.borderColor).toBe('var(--kroma-danger)');
  });

  it('edges an invalid radio in danger', () => {
    expect(radioVariants({ invalid: true }, { hover: true }).root.borderColor).toBe(
      'var(--kroma-danger)',
    );
  });
});
