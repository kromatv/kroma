import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import type { ItemId } from '../media';
import { GenerationId, type SubtitleId } from './ids';
import { DownloadedSub, type GenerateReq, SubCapabilities, SubtitleGeneration } from './schemas';

const GenerationStarted = z.object({ genId: GenerationId });

/** On-device subtitle generation: transcribe the audio (Whisper) or translate an
 * existing track (LLM), poll live progress, cancel, and delete generated tracks. */
export default function subtitlesApi(ctx: RequestContext) {
  return {
    capabilities: (id: ItemId) =>
      ctx.get('/items/:id/subtitles/capabilities', SubCapabilities, { params: { id } }),

    downloaded: (id: ItemId) =>
      ctx.get('/items/:id/subtitles/downloaded', DownloadedSub.array(), { params: { id } }),

    delete: (id: ItemId, subId: SubtitleId) =>
      ctx.delete('/items/:id/subtitles/downloaded/:subId', { params: { id, subId } }),

    /** Returns at once with a `genId`: poll {@link subtitlesApi.generations}, then refresh the
     * list. */
    generate: (id: ItemId, req: GenerateReq) =>
      ctx.post('/items/:id/subtitles/generate', GenerationStarted, {
        params: { id },
        body: req,
      }),

    generations: (id: ItemId) =>
      ctx.get('/items/:id/subtitles/generations', SubtitleGeneration.array(), { params: { id } }),

    cancel: (id: ItemId, genId: GenerationId) =>
      ctx.delete('/items/:id/subtitles/generations/:genId', { params: { id, genId } }),
  };
}

declare module '../../core/client' {
  interface Domains {
    subtitles: ReturnType<typeof subtitlesApi>;
  }
}
