// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type TypeRole, typeSpec } from '#ui/core/tokens';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { DataField } from './data-field.component';

afterEach(cleanup);

const SIZES: readonly ControlSize[] = ['sm', 'md', 'tv'];

// jsdom leaves a `var()` unresolved, so a size is read back off the role the
// property names.
const roleSize = (fontSize: string): number => {
  const role = /--type-([a-z0-9-]+)-size/.exec(fontSize)?.[1];
  if (!role) {
    return Number.parseFloat(fontSize);
  }
  const camel = role.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()) as TypeRole;
  return typeSpec[camel].size;
};

describe('<DataField>', () => {
  it('renders the pair from its parts', () => {
    render(
      <DataField.Root>
        <DataField.Label>Duree</DataField.Label>
        <DataField.Value>2 h 04</DataField.Value>
      </DataField.Root>,
    );
    expect(screen.getByText('Duree')).toBeTruthy();
    expect(screen.getByText('2 h 04')).toBeTruthy();
  });

  it('sets the label as an overline at every size, and never as the value', () => {
    for (const size of SIZES) {
      render(
        <DataField.Root size={size}>
          <DataField.Label>Duree</DataField.Label>
          <DataField.Value>2 h 04</DataField.Value>
        </DataField.Root>,
      );
      const label = getComputedStyle(screen.getByText('Duree'));
      const value = getComputedStyle(screen.getByText('2 h 04'));
      expect(label.textTransform).toBe('uppercase');
      expect(value.textTransform).not.toBe('uppercase');
      expect(roleSize(label.fontSize)).toBeLessThan(roleSize(value.fontSize));
      cleanup();
    }
  });

  it('grows the pair with the size it was given', () => {
    const sizes = SIZES.map((size) => {
      render(
        <DataField.Root size={size}>
          <DataField.Label>Duree</DataField.Label>
          <DataField.Value>2 h 04</DataField.Value>
        </DataField.Root>,
      );
      const at = getComputedStyle(screen.getByText('2 h 04')).fontSize;
      cleanup();
      return at;
    });
    expect(new Set(sizes).size).toBe(SIZES.length);
  });

  it('clamps a value only when asked', () => {
    render(
      <DataField.Root>
        <DataField.Label>Chemin</DataField.Label>
        <DataField.Value>/Volumes/video/films</DataField.Value>
      </DataField.Root>,
    );
    expect(getComputedStyle(screen.getByText('/Volumes/video/films')).textOverflow).not.toBe(
      'ellipsis',
    );
    cleanup();
    render(
      <DataField.Root>
        <DataField.Label>Chemin</DataField.Label>
        <DataField.Value lines={1}>/Volumes/video/films</DataField.Value>
      </DataField.Root>,
    );
    expect(getComputedStyle(screen.getByText('/Volumes/video/films')).textOverflow).toBe(
      'ellipsis',
    );
  });

  it('refuses a part used outside the Root, rather than rendering something wrong', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<DataField.Value>2 h 04</DataField.Value>)).toThrow(/DataField.Value/);
    quiet.mockRestore();
  });
});
