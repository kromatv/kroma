const QUERY_CODE = /[?&]code=(\d{4,8})/;
const BARE_CODE = /^\d{4,8}$/;

/** The Quick Connect code of a scanned QR: the authorize URL's `code`, or a
 *  bare numeric code. */
export function codeFromQr(payload: string): string | null {
  return QUERY_CODE.exec(payload)?.[1] ?? BARE_CODE.exec(payload.trim())?.[0] ?? null;
}
