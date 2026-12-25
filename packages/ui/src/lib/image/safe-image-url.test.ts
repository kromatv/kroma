import { describe, expect, it } from 'vitest';
import { safeImageUrl } from './safe-image-url';

describe('safeImageUrl', () => {
  it('passes our own artwork paths through untouched', () => {
    expect(safeImageUrl('/api/images/abc?w=200')).toBe('/api/images/abc?w=200');
    expect(safeImageUrl('poster.jpg')).toBe('poster.jpg');
    expect(safeImageUrl('//cdn.example.com/a.jpg')).toBe('//cdn.example.com/a.jpg');
  });

  it('allows the schemes that only ever paint', () => {
    expect(safeImageUrl('https://image.tmdb.org/t/p/w780/x.jpg')).toBe(
      'https://image.tmdb.org/t/p/w780/x.jpg',
    );
    expect(safeImageUrl('http://nas.local/a.png')).toBe('http://nas.local/a.png');
    expect(safeImageUrl('blob:https://app/9f')).toBe('blob:https://app/9f');
    expect(safeImageUrl('data:image/png;base64,iVBOR')).toBe('data:image/png;base64,iVBOR');
  });

  it('rejects a scheme that navigates or executes', () => {
    expect(safeImageUrl('javascript:alert(1)')).toBeNull();
    expect(safeImageUrl('  JaVaScRiPt:alert(1)')).toBeNull();
    // data:text/html is a payload.
    expect(safeImageUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeImageUrl('vbscript:msgbox')).toBeNull();
  });

  it('rejects a scheme smuggled past the check with a tab or a newline', () => {
    // A browser drops tab, CR and LF from a URL before it reads it.
    expect(safeImageUrl('java\nscript:alert(1)')).toBeNull();
    expect(safeImageUrl('java\tscript:alert(1)')).toBeNull();
    expect(safeImageUrl('jav\rascript:alert(1)')).toBeNull();
    expect(safeImageUrl('data:text/ht\nml,<script>alert(1)</script>')).toBeNull();
  });

  it('keeps stripping to the scheme check, leaving a real path usable', () => {
    expect(safeImageUrl('/api/images/\nabc')).toBe('/api/images/abc');
    expect(safeImageUrl('\n')).toBeNull();
  });

  it('reads the scheme only up to the first delimiter', () => {
    expect(safeImageUrl('/api/images/abc?to=10:30')).toBe('/api/images/abc?to=10:30');
    expect(safeImageUrl('?season=1:2')).toBe('?season=1:2');
    expect(safeImageUrl('C:/Users/art.jpg')).toBeNull();
    expect(safeImageUrl('custom:poster.jpg')).toBeNull();
  });

  it('treats absent artwork as absent', () => {
    expect(safeImageUrl(null)).toBeNull();
    expect(safeImageUrl(undefined)).toBeNull();
    expect(safeImageUrl('')).toBeNull();
  });
});
