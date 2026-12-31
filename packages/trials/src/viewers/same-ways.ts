import type { Viewer } from './viewer';

const KEPT_MS = 5000;
const PANELS = { sound: /^Audio tracks?$/, subtitles: /^Subtitles$/ };

type Ways = Pick<Viewer, 'choose' | 'see' | 'control' | 'back'>;

/** What a person does the same way on a television and in a browser. */
export function sameWays({
  choose,
  see,
  control,
  back,
}: Ways): Pick<Viewer, 'season' | 'keep' | 'track'> {
  return {
    season: (number) => choose(new RegExp(`^Season ${number}\\b`)),
    keep: async () => {
      await choose(/^Add to my list$/);
      await see(/^(In|Remove from) my list$/, KEPT_MS);
    },
    track: async (kind, name) => {
      await control(PANELS[kind]);
      await choose(name);
      await back();
    },
  };
}
