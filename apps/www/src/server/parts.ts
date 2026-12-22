const ASKED = /^bytes=(?:(\d+)-(\d*)|-(\d+))$/;

interface Part {
  first: number;
  last: number;
}

function partOf(range: string, size: number): Part | null {
  const asked = ASKED.exec(range);
  if (!asked) {
    return null;
  }
  const [, from, to, tail] = asked;
  if (tail) {
    return { first: Math.max(0, size - Number(tail)), last: size - 1 };
  }
  const first = Number(from);
  const last = to ? Number(to) : Number.POSITIVE_INFINITY;
  return last < first ? null : { first, last: Math.min(last, size - 1) };
}

function askedRange({ headers }: Request, file: Response): string | null {
  const known = headers.get('if-range');
  return known === null || known === file.headers.get('etag') ? headers.get('range') : null;
}

function headersOf(file: Response, more: Readonly<Record<string, string>> = {}): Headers {
  const headers = new Headers(file.headers);
  headers.set('accept-ranges', 'bytes');
  for (const [name, value] of Object.entries(more)) {
    headers.set(name, value);
  }
  return headers;
}

function cut(file: Response, bytes: ArrayBuffer, { first, last }: Part): Response {
  const size = bytes.byteLength;
  if (first > last) {
    const headers = headersOf(file, { 'content-range': `bytes */${size}`, 'content-length': '0' });
    return new Response(null, { status: 416, headers });
  }
  const headers = headersOf(file, {
    'content-range': `bytes ${first}-${last}/${size}`,
    'content-length': String(last - first + 1),
  });
  return new Response(bytes.slice(first, last + 1), { status: 206, headers });
}

/** Answers with the part of a file the browser asked for. Safari plays no video from a server
 *  that always sends the whole of it, as Cloudflare does for a static asset. */
export async function inParts(request: Request, file: Response): Promise<Response> {
  const range = askedRange(request, file);
  if (range === null || file.status !== 200 || request.method !== 'GET') {
    return new Response(file.body, { status: file.status, headers: headersOf(file) });
  }
  const bytes = await file.arrayBuffer();
  const part = partOf(range, bytes.byteLength);
  return part ? cut(file, bytes, part) : new Response(bytes, { headers: headersOf(file) });
}
