import type { RequestContext } from '../../core/http';
import { artworkWidth } from './artwork-scale';
import type { Metadata } from './credits';
import type { ItemId, ShowId } from './ids';
import type { MediaItem, Show } from './schemas';

// The server composes these and hands them over as paths, but they still need the credential a
// player cannot send as a header.
const isItemBytes = (url: string) => url.startsWith('/api/items/');

const withParam = (url: string, name: string, value: string) =>
  `${url}${url.includes('?') ? '&' : '?'}${name}=${value}`;

const isAbsolute = (url: string) => /^https?:\/\//.test(url);

function sized(ctx: RequestContext, url: string, width?: number): string {
  return width ? withParam(url, 'w', String(artworkWidth(width, ctx.artworkScale?.()))) : url;
}

function ticketed(ctx: RequestContext, url: string): string {
  const held = ctx.mediaTicket();
  return held && isItemBytes(url) ? withParam(url, 't', held) : url;
}

async function externalBlob(ctx: RequestContext, url: string): Promise<Blob> {
  const res = await ctx.external(url);
  if (!res.ok) {
    throw new Error(`poster ${res.status}`);
  }
  return res.blob();
}

function posterBlob(ctx: RequestContext, item: Pick<MediaItem, 'id' | 'metadata'>): Promise<Blob> {
  const stored = item.metadata?.posterUrl;
  if (!stored) {
    return ctx.blob('/items/:id/poster', { params: { id: item.id } });
  }
  return isAbsolute(stored) ? externalBlob(ctx, stored) : ctx.blob(stored.replace(/^\/api\b/, ''));
}

/** Artwork URLs: resolving stored art against the server, at the size it is drawn. */
export function artworkApi(ctx: RequestContext) {
  /** Pass the width it is shown at: a television that decodes a hundred full-size pictures
   * stutters. TMDB's own addresses are absolute and come back as they are. */
  const resolve = (url?: string | null, width?: number): string | null => {
    if (!url) {
      return null;
    }
    return isAbsolute(url) ? url : `${ctx.baseUrl}${ticketed(ctx, sized(ctx, url, width))}`;
  };

  const posterUrl = (id: ItemId) => ctx.url('/items/:id/poster', { params: { id } });

  const showPosterUrl = (id: ShowId) => ctx.url('/shows/:id/poster', { params: { id } });

  return {
    resolve,
    posterUrl,
    showPosterUrl,

    posterFor: (x: { id: ItemId; metadata?: Metadata | null }, width?: number): string =>
      resolve(x.metadata?.posterUrl, width) ?? posterUrl(x.id),

    showPosterFor: (x: Pick<Show, 'id' | 'metadata'>, width?: number): string =>
      resolve(x.metadata?.posterUrl, width) ?? showPosterUrl(x.id),

    backdropFor: (x: { metadata?: Metadata | null }, width?: number): string | null =>
      resolve(x.metadata?.backdropUrl, width),

    /** Only a show has one. */
    themeFor: (x: { metadata?: Metadata | null }): string | null => resolve(x.metadata?.themeUrl),

    /** A raster first: NSImage cannot draw the generated SVG. */
    posterBlob: (item: Pick<MediaItem, 'id' | 'metadata'>) => posterBlob(ctx, item),
  };
}
