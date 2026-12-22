// Static import on purpose: Metro has no code splitting, and a dynamic `import()`
// throws "Expected HMRClient.setup() call at startup" without the dev server.
import createQr from 'qrcode-generator';

/** The page of the server at `baseUrl` that approves `code`, or `''` for an
 * address that is not one. */
export function connectUrl(baseUrl: string, code: string): string {
  try {
    const url = new URL(baseUrl);
    url.pathname = '/connect';
    url.search = `?code=${code}`;
    return url.toString();
  } catch {
    return '';
  }
}

/** `url` as a QR in SVG, or `null` when there is none to draw: the code beside
 * it still pairs. */
export function pairingQr(url: string): string | null {
  if (!url) {
    return null;
  }
  try {
    const qr = createQr(0, 'M');
    qr.addData(url);
    qr.make();
    return qr.createSvgTag({ cellSize: 6, margin: 1, scalable: true });
  } catch (error) {
    // oxlint-disable-next-line no-console -- the code still pairs, so nothing on screen says that its QR is missing.
    console.warn('[kroma] QR code unavailable:', error);
    return null;
  }
}
