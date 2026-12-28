// @vitest-environment jsdom
import { type StyleProp, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { staticStates } from './atomic/static-style';
import { bindRecipe, sv } from './recipe';
import { createStyleRuntime } from './style-runtime';
import { registered, resolveStyles, sharedStyle, style, styles } from './styles';

const flat = (s: StyleProp<ViewStyle & TextStyle>) => StyleSheet.flatten(s);

describe('styles', () => {
  const s = styles({
    row: { row: true, align: 'center', gap: 6, px: 8, radius: 'sm' },
    label: { fontSize: 13, color: 'textMuted' },
    wash: { bg: 'white/6' },
  });

  it('speaks the shorthand vocabulary', () => {
    expect(flat(s.row)).toMatchObject({
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingStart: 8,
      paddingEnd: 8,
      borderRadius: 'var(--radius-sm)',
    });
  });

  it('resolves colour tokens and the alpha suffix', () => {
    expect(flat(s.label).color).toBe('var(--kroma-text-muted)');
    expect(flat(s.wash).backgroundColor).toBe('rgba(255, 255, 255, 0.06)');
  });

  it('keeps every entry identity-stable, so a re-render is a cache hit', () => {
    expect(s.row).toBe(s.row);
    expect(styles({ a: { flex: true } }).a).not.toBe(s.row);
  });

  it('rejects writes, so a caller cannot mutate a shared style', () => {
    expect(() => {
      Object.assign(s, { row: {} });
    }).toThrow();
    expect(Object.isFrozen(s.row)).toBe(true);
  });

  it('names every key it was given, and only those', () => {
    expect(Object.keys(s)).toEqual(['row', 'label', 'wash']);
    expect('row' in s).toBe(true);
    expect('nope' in s).toBe(false);
    expect(Object.getOwnPropertyDescriptor(s, 'nope')).toBeUndefined();
  });

  it('rejects redefining or deleting an entry as firmly as writing one', () => {
    expect(() => Object.defineProperty(s, 'row', { value: {} })).toThrow();
    expect(Reflect.deleteProperty(s, 'row')).toBe(false);
    expect(Object.keys(s)).toEqual(['row', 'label', 'wash']);
  });

  it('registers through StyleSheet, so the web compiles atomic classes', () => {
    // Registration is what turns a repeated declaration into one shared class
    // instead of bytes re-serialised onto every element.
    const flattened = StyleSheet.flatten(s.wash);
    expect(flattened).toEqual({ backgroundColor: 'rgba(255, 255, 255, 0.06)' });
  });

  it('keeps what a state changes out of the style at rest', () => {
    const card = styles({ card: { p: 4, bg: 'surface1', ':hover': { bg: 'surface2' } } }).card;

    expect(flat(card)).toEqual({
      backgroundColor: 'var(--kroma-surface-1)',
      paddingTop: 4,
      paddingEnd: 4,
      paddingBottom: 4,
      paddingStart: 4,
    });
    expect(Object.keys(staticStates(card))).toEqual(['hover']);
    expect(Object.isFrozen(staticStates(card).hover)).toBe(true);
  });

  it('deduplicates identical declarations across separate sets', () => {
    const a = styles({ x: { bg: 'accent' } });
    const b = styles({ y: { bg: 'accent' } });
    expect(flat(a.x)).toEqual(flat(b.y));
  });
});

describe('style', () => {
  it('comes back as it is once it is bound', () => {
    const scope = createStyleRuntime();
    const bound = resolveStyles(styles({ row: { p: 8 } }), scope);
    const recipe = bindRecipe(sv({ base: { p: 8 } }), scope);

    expect(resolveStyles(bound, scope)).toBe(bound);
    expect(bindRecipe(recipe, scope)).toBe(recipe);
  });

  it('is the single-value form', () => {
    expect(flat(style({ px: 12, bg: 'surface2' }))).toEqual({
      paddingStart: 12,
      paddingEnd: 12,
      backgroundColor: 'var(--kroma-surface-2)',
    });
  });
});

describe('sharedStyle', () => {
  it('hands the same object to every caller of one key', () => {
    const a = sharedStyle('bar:40', { width: 40 });
    expect(sharedStyle('bar:40', { width: 40 })).toBe(a);
    expect(sharedStyle('bar:41', { width: 41 })).not.toBe(a);
  });

  it('stops remembering past its cap, and still resolves correctly', () => {
    for (let i = 0; i < 4096; i++) {
      sharedStyle(`fill:${i}`, { width: i });
    }
    const first = sharedStyle('overflow', { width: 7 });
    const second = sharedStyle('overflow', { width: 7 });
    expect(flat(first)).toEqual({ width: 7 });
    expect(second).not.toBe(first);
  });
});

describe('styles over a static entry', () => {
  it('hands the static entry back as it is, beside the entries it resolves', async () => {
    const { staticStyle } = await import('./atomic/register');
    const compiled = staticStyle({ opacity: 0.5 });
    const s = styles({ dim: compiled, row: { row: true } });

    expect(s.dim).toBe(compiled);
    expect(flat(s.row)).toEqual({ flexDirection: 'row' });
  });
});

describe('registered', () => {
  it('hands the same registered style to every caller rebuilding the same paint', () => {
    const a = registered([{ paddingTop: 8 }, { opacity: 0.5 }]);
    const b = registered({ paddingTop: 8, opacity: 0.5 });

    expect(b).toBe(a);
    expect(flat(a)).toEqual({ paddingTop: 8, opacity: 0.5 });
    expect(registered({ paddingTop: 9 })).not.toBe(a);
    expect(flat(registered(undefined))).toEqual({});
  });

  it('is an empty style for none at all, which React Native flattens to nothing', () => {
    vi.spyOn(StyleSheet, 'flatten').mockReturnValueOnce(undefined);

    const none = registered(undefined);

    expect(none).toEqual({});
  });
});
