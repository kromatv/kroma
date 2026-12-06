import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import {
  GEN_LANGS,
  GenerationId,
  type SubCapabilities,
  SubtitleId,
} from '@kromatv/client/subtitles';
import { LANG_OFF } from '@kromatv/core';
import {
  type PlayerSub,
  type SubtitleGenBundle,
  type SubtitleGenRequest,
  useSubtitleGenerations,
} from '@kromatv/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LangPrefs } from '#tv/app/lang-pref.hook';
import { useSubtitleSelection } from '#tv/features/playback/player/use-subtitle-selection.hook';

export interface TvSubtitles {
  subtitles: PlayerSub[];
  activeIndex: number | null;
  setActive: (index: number | null) => void;
  markFailed: (index: number) => void;
  subtitleGen: SubtitleGenBundle;
}

/**
 * TV subtitle state for the shared player: the renderable tracks mapped to
 * {@link PlayerSub}, plus the generation bundle the shared Settings panel
 * consumes. The account's preferred language is applied on open and updated
 * by the picker, so turning on French subtitles here carries to the next title.
 */
export function useTvSubtitles(
  client: KromaClient,
  item: MediaItem,
  langs: LangPrefs,
): TvSubtitles {
  const sel = useSubtitleSelection(client, item, langs.subtitle);
  const [caps, setCaps] = useState<SubCapabilities | null>(null);

  useEffect(() => {
    let cancelled = false;
    client.subtitles
      .capabilities(item.id)
      .then((c) => !cancelled && setCaps(c))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, item.id]);

  const { generations, cancel, refresh } = useSubtitleGenerations(client, item.id, {
    active: true,
    onComplete: sel.reload,
  });

  const subtitles = useMemo<PlayerSub[]>(
    () =>
      sel.rendered.map((s) => ({
        index: s.index,
        language: s.language,
        label: s.label,
        title: s.title,
        codec: s.ai ? 'SRT' : (item.subtitles[s.index]?.codec ?? 'SUB'),
        url: s.url,
        ai: s.ai,
        selectable: Boolean(s.url),
        subId: s.subId,
      })),
    [sel.rendered, item.subtitles],
  );

  // A pick is also a preference. Turning subtitles OFF is a real choice, so it
  // is remembered as such; picking a track whose language the file never
  // declared leaves the stored preference alone (there is nothing to store).
  const { pick } = sel;
  const { setSubtitle } = langs;
  const setActive = useCallback(
    (index: number | null) => {
      pick(index);
      if (index == null) {
        setSubtitle(LANG_OFF);
        return;
      }
      const language = sel.rendered.find((s) => s.index === index)?.language;
      if (language) {
        setSubtitle(language);
      }
    },
    [pick, setSubtitle, sel.rendered],
  );

  const onDelete = useCallback(
    (subId: string) => {
      void client.subtitles
        .delete(item.id, SubtitleId.parse(subId))
        .then(() => sel.reload())
        .catch(() => undefined);
    },
    [client, item.id, sel],
  );

  const onStart = useCallback(
    (req: SubtitleGenRequest) => {
      const lang = GEN_LANGS.find((l) => l.code === req.lang) ?? GEN_LANGS[0];
      if (!lang) {
        return;
      }
      const done = () => {
        refresh();
        sel.reload();
      };
      if (req.mode === 'transcribe') {
        void client.subtitles
          .generate(item.id, {
            mode: 'transcribe',
            lang: lang.label,
            spokenLang: lang.code,
            quality: req.quality ?? 'balanced',
          })
          .then(done)
          .catch(() => undefined);
      } else {
        const src = sel.rendered.find((s) => s.index === req.sourceIndex && s.url);
        if (!src) {
          return;
        }
        void client.subtitles
          .generate(item.id, {
            mode: 'translate',
            lang: lang.label,
            ...(src.subId ? { sourceSubId: src.subId } : { sourceTrack: src.index }),
          })
          .then(done)
          .catch(() => undefined);
      }
    },
    [client, item.id, sel, refresh],
  );

  const subtitleGen: SubtitleGenBundle = {
    canCreate: Boolean(caps?.transcribe || caps?.translate),
    canDelete: Boolean(caps?.delete),
    caps,
    pending: generations.filter((g) => g.status !== 'done'),
    onCancel: (id) => cancel(GenerationId.parse(id)),
    onDelete,
    onStart,
  };

  return { subtitles, activeIndex: sel.active, setActive, markFailed: sel.drop, subtitleGen };
}
