// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import type { GlassBackdropProps, GlassKind } from '#ui/components/atoms/frost';
import { DEFAULT_STYLE_SCOPE } from '#ui/core/style-scope';
import { glassCoat } from './glass-coat';

const DANGER = '#E8536A';

function coated(surface: ViewStyle, painted: ViewStyle | null = null, kind: GlassKind = 'pane') {
  const drawn = vi.fn((_props: GlassBackdropProps) => null);
  const coat = glassCoat(surface, drawn, { kind, scope: DEFAULT_STYLE_SCOPE });

  const { container } = render(painted ? coat.layerFor(painted) : coat.layer);

  const glass = drawn.mock.calls.at(-1)?.[0];
  return { coat, container, glass, box: StyleSheet.flatten(glass?.style) ?? {} };
}

describe('a glass coat', () => {
  it("takes the surface's own fill and edge off", () => {
    const { coat } = coated({ backgroundColor: 'rgba(10, 10, 12, 0.7)' });

    expect(StyleSheet.flatten(coat.style)).toMatchObject({
      backgroundColor: 'transparent',
      borderColor: 'transparent',
    });
  });

  it('washes the glass with that fill', () => {
    const { glass } = coated({ backgroundColor: 'rgba(10, 10, 12, 0.7)' });

    expect(glass).toMatchObject({ wash: 'rgba(10, 10, 12, 0.55)', tint: 'dark' });
  });

  it('follows the fill of a surface that repaints itself', () => {
    const rest = { backgroundColor: 'rgba(255, 255, 255, 0.11)' };

    const { glass } = coated(rest, { backgroundColor: 'rgba(255, 255, 255, 0.22)' });

    expect(glass?.wash).toBe('rgba(113, 113, 115, 0.55)');
  });

  it('washes a lens with its fill as it is, over the glass it stands on', () => {
    const { glass } = coated({ backgroundColor: 'rgba(255, 255, 255, 0.12)' }, null, 'lens');

    expect(glass).toMatchObject({ kind: 'lens', wash: 'rgba(255, 255, 255, 0.12)', tint: 'dark' });
  });

  it('covers the whole box, border included, and clips nothing', () => {
    const { box } = coated({ borderRadius: 12, borderWidth: 1, borderColor: 'white' });

    expect(box).toMatchObject({ top: -1, bottom: -1, borderRadius: 12 });
    expect(box.overflow).toBeUndefined();
  });

  it('keeps the corners a group flattened', () => {
    const { box } = coated({ borderRadius: 12, borderTopEndRadius: 0 });

    expect(box).toMatchObject({ borderRadius: 12, borderTopEndRadius: 0 });
  });

  it('is laid in the order it is written, which needs nothing of its surface', () => {
    expect(coated({ borderRadius: 12 }).box.zIndex).toBeUndefined();
  });

  it('leaves a plain edge to the rim of a dark glass', () => {
    const edge = { borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.14)' };

    expect(coated(edge).container.childElementCount).toBe(0);
  });

  it('draws a plain edge above a light glass, whose rim is white', () => {
    const paper = { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(0, 0, 0, 0.1)' };

    expect(coated(paper).container.childElementCount).toBe(1);
  });

  it('draws an edge that says something in colour above the glass', () => {
    const edge = { borderWidth: 1, borderColor: DANGER };

    expect(coated(edge).container.childElementCount).toBe(1);
  });
});
