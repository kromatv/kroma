import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectUrl, pairingQr } from './pairing-qr';

afterEach(() => vi.restoreAllMocks());

describe('connectUrl', () => {
  it("opens the server's own page with the code filled in", () => {
    expect(connectUrl('https://nas:4040/api?x=1', '4821')).toBe(
      'https://nas:4040/connect?code=4821',
    );
  });

  it('is empty for an address that is not one', () => {
    expect(connectUrl('nas', '4821')).toBe('');
  });
});

describe('pairingQr', () => {
  it('draws the address as an SVG that takes the size of its box', () => {
    const svg = pairingQr('https://nas:4040/connect?code=4821') ?? '';

    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 176 176"/);
    expect(svg).not.toMatch(/^<svg [^>]*width=/);
  });

  it('draws nothing without an address', () => {
    expect(pairingQr('')).toBeNull();
  });

  it('warns and draws nothing for an address too long for a QR', () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);

    const qr = pairingQr(`https://nas/${'x'.repeat(3000)}`);

    expect(qr).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
  });
});
