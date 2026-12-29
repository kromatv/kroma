import { describe, expect, it, vi } from 'vitest';
import { clamp01, endsAtClock, pct, sliderToVolume, volumeStep, volumeToSlider } from './fmt';

describe('endsAtClock', () => {
  it('returns an empty string for missing / non-positive runtimes', () => {
    expect(endsAtClock(null)).toBe('');
    expect(endsAtClock(undefined)).toBe('');
    expect(endsAtClock(0)).toBe('');
    expect(endsAtClock(-5000)).toBe('');
  });

  it('formats the fr 24h "22h38" clock, zero-padding minutes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    const remainingMs = 42 * 60_000; // 42 minutes from now
    // Derive expectation from the same local-time construction so the assertion
    // is timezone-independent (getHours/getMinutes are local on both sides).
    const d = new Date(Date.now() + remainingMs);
    const expected = `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
    expect(endsAtClock(remainingMs)).toBe(expected);
    expect(endsAtClock(remainingMs, 'fr')).toBe(expected);
    expect(/h\d{2}$/.test(endsAtClock(remainingMs))).toBe(true);
  });

  it('writes the time the way another language does, and a regional French as French', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));

    const german = endsAtClock(90 * 60_000, 'de');
    const swiss = endsAtClock(90 * 60_000, 'fr-CH');

    expect(german).toMatch(/^\d{1,2}:\d{2}$/);
    expect(swiss).toMatch(/^\d{1,2}h\d{2}$/);
  });

  it('falls back to plain figures for a locale the runtime does not know', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));

    expect(endsAtClock(90 * 60_000, 'not a locale')).toMatch(/^\d{2}:\d{2}$/);
  });

  it('is on the clock the reader chose, whatever the language writes', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 1, 21, 8) });

    expect(endsAtClock(90 * 60_000, 'fr', '12h')).toMatch(/^10:38\sPM$/);
    expect(endsAtClock(90 * 60_000, 'fr', '24h')).toBe('22h38');
    expect(endsAtClock(90 * 60_000, 'en', '24h')).toBe('22:38');
  });

  it('formats the en locale as a 12h AM/PM clock', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    const out = endsAtClock(90 * 60_000, 'en');
    expect(out).toMatch(/^\d{1,2}:\d{2}\s?[AP]M$/i);
  });
});

describe('clamp01', () => {
  it('passes through values already inside [0, 1]', () => {
    expect(clamp01(0)).toBe(0);
    expect(clamp01(0.5)).toBe(0.5);
    expect(clamp01(1)).toBe(1);
  });

  it('clamps out-of-range values to the nearest bound', () => {
    expect(clamp01(-3)).toBe(0);
    expect(clamp01(2.7)).toBe(1);
  });
});

describe('pct', () => {
  it('returns the clamped percentage of value within total', () => {
    expect(pct(1, 4)).toBe(25);
    expect(pct(2, 2)).toBe(100);
    expect(pct(0, 10)).toBe(0);
  });

  it('clamps a value beyond total to 100', () => {
    expect(pct(15, 10)).toBe(100);
  });

  it('is safe (0) when total is zero or negative', () => {
    expect(pct(5, 0)).toBe(0);
    expect(pct(5, -1)).toBe(0);
  });
});

describe('the volume rail', () => {
  it('is linear in the level the viewer reads', () => {
    expect(sliderToVolume(0)).toBe(0);
    expect(sliderToVolume(0.5)).toBe(0.5);
    expect(sliderToVolume(1)).toBe(1);
    expect(volumeToSlider(0.25)).toBe(0.25);
  });

  it('puts 100% halfway along a rail that reaches 200%', () => {
    expect(sliderToVolume(0.5, 2)).toBe(1);
    expect(sliderToVolume(1, 2)).toBe(2);
    expect(volumeToSlider(1, 2)).toBe(0.5);
    expect(volumeToSlider(1.5, 2)).toBe(0.75);
  });

  it('clamps out-of-range inputs', () => {
    expect(sliderToVolume(-1)).toBe(0);
    expect(sliderToVolume(2)).toBe(1);
    expect(volumeToSlider(-1)).toBe(0);
    expect(volumeToSlider(3, 2)).toBe(1);
  });
});

describe('volumeStep', () => {
  it('moves by 5% of real volume and clamps to the ceiling and to silence', () => {
    expect(volumeStep(0.5, 1)).toBe(0.55);
    expect(volumeStep(0.5, -1)).toBe(0.45);
    expect(volumeStep(0.98, 1)).toBe(1);
    expect(volumeStep(0.98, 1, 2)).toBe(1.03);
    expect(volumeStep(1.98, 1, 2)).toBe(2);
    expect(volumeStep(0.02, -1)).toBe(0);
  });
});
