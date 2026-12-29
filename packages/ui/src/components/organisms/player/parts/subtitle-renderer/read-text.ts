const MAX_BYTES = 8 * 1024 * 1024;

/** The text at `url`. Rejects when it is refused, or too large to be subtitles. */
export async function readText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    throw new Error('track too large');
  }
  const raw = await response.text();
  if (raw.length > MAX_BYTES) {
    throw new Error('track too large');
  }
  return raw;
}
