import { describe, expect, it } from 'vitest';
import { castOffer } from './cast-offer';

function airPlay(available: Readonly<{ available: boolean }>) {
  return { ...available, active: false, show: () => undefined };
}

describe('castOffer', () => {
  it('offers nothing when no receiver and no AirPlay screen is in reach', () => {
    const offer = castOffer({ available: false }, airPlay({ available: false }));

    expect(offer).toEqual({ cast: false, airPlay: null });
  });

  it('shows the button for receivers alone, with no AirPlay choice', () => {
    const offer = castOffer({ available: true }, airPlay({ available: false }));

    expect(offer).toEqual({ cast: true, airPlay: null });
  });

  it('shows the button for AirPlay alone and hands it over as a choice', () => {
    const screen = airPlay({ available: true });

    const offer = castOffer({ available: false }, screen);

    expect(offer.cast).toBe(true);
    expect(offer.airPlay).toBe(screen);
  });
});
