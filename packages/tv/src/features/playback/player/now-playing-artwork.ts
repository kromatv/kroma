import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { webDocument } from '@kromatv/ui/kit';

const POSTER_W = 342;
const POSTER_H = 513;
const JPEG_QUALITY = 0.82;

function loaded(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', () => reject(new Error('the poster did not load')));
    image.src = url;
  });
}

function drawn(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = webDocument()?.createElement('canvas');
  const context = canvas?.getContext('2d');
  if (!canvas || !context) {
    throw new Error('no canvas to draw the poster on');
  }
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  context.drawImage(image, 0, 0, POSTER_W, POSTER_H);
  return canvas;
}

// JPEG, not PNG: a poster is a photo, so this is far smaller on the Tauri IPC
// (the bytes cross as a number[]); NSImage decodes it just the same.
function jpegOf(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const encoded = (jpeg: Blob | null) =>
      jpeg ? resolve(jpeg) : reject(new Error('the canvas gave no poster'));
    canvas.toBlob(encoded, 'image/jpeg', JPEG_QUALITY);
  });
}

// Re-encodes any poster blob (WebP / JPEG / the generated SVG) as JPEG: a
// raster the OS's NSImage decodes reliably, since it can't render SVG at all.
async function rasterized(poster: Blob): Promise<Uint8Array> {
  const url = URL.createObjectURL(poster);
  try {
    const jpeg = await jpegOf(drawn(await loaded(url)));
    return new Uint8Array(await jpeg.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The poster of `item` as the bytes of a JPEG for the OS widget, none where it
 * cannot be had: the real cached art, after a full-item fetch for a lightweight
 * item that came without its metadata. */
export async function posterBytes(client: KromaClient, item: MediaItem): Promise<number[]> {
  try {
    const full = item.metadata?.posterUrl
      ? item
      : await client.media.item(item.id).catch(() => item);
    return Array.from(await rasterized(await client.media.artwork.posterBlob(full)));
  } catch {
    return [];
  }
}
