import type { PlayerSub } from '#ui/components/organisms/player/types';

export // The renderer fetches the track's url itself, and a `data:` url is a url, so the
// workbench gets actual cues instead of an empty caption area.
const CUES = `WEBVTT

00:00:00.000 --> 00:00:20.000
I've seen things you people wouldn't believe.

00:00:20.000 --> 00:00:40.000
Attack ships on fire off the shoulder of Orion.

00:00:40.000 --> 00:01:00.000
All those moments will be lost in time,
like tears in rain.
`;

export const VTT = `data:text/vtt,${encodeURIComponent(CUES)}`;

export const TRACK: PlayerSub[] = [
  { index: 0, language: 'eng', label: 'English', codec: 'webvtt', url: VTT, selectable: true },
];

const LINE =
  'iVBORw0KGgoAAAANSUhEUgAAARgAAAArAgMAAADeeX+oAAAADFBMVEUAAAAAAACWlpb///84BYgSAAAABHRSTlMA' +
  '////sy1AiAAAA31JREFUeNqtlr9uIzcQxn8jcI2Dqy2s4M6V2ssjJIXHb7CFrPwpghRpfJUfYR9BRSI3LlI4OFh7' +
  'xaZN43mKNGlcOcHZBSvHsAgxBbmSYku2DjgCuyC5s9/MfJwZjpCHDLkxthx9jb9XNMuNXjdxUG6LgiIl6HLDFRWf' +
  'POTJTm9hwruL7XF2p/Xh9Jw1Tm0exZG+KOMOsxF/ftwkUm5BWm8bPt3ngJEtSFsqmky2PheAOFoP0wXWjfW1Afo6' +
  'awEkiRwtorOoAmC6uusuG2Q4a7kB31dgr1CqlkIpABg6pGr70M+aqk630Ye9zE3TfGDWNAalAkgJDirSIwBONC/J' +
  '4AAqCqKPKRZg5wLd/00QvpiqyweO7PHuolvKdEzKBMf3FykaercrUbwzrX+SsYyLWl3vZ44FYH8sU9V9lePM9Vve' +
  'ADI9p9yt5NwB9GLTADdN4q+nvC5gUJavQXQZvmOQWgG0zo6A/giFrIkbl07mFVotyFiIDUpAeosPsp6bDDMAcaLx' +
  'jL1FFrwC45Xrpnm/YHZCpU9hBqeg34II//5hDuDGaBhwfZoPDe5Os07HX39niv8PM7+s+WpuguMKEwfMLDamnERL' +
  'FA+4itYlbR1x5VOYgCdg4MBfLdNAIxiHaVGTYMoSrHash/E+xWgiIGuOsfWpaiqx9V1idYX0cYbfgjcPJUbgEPAQ' +
  'hRCCz45E8hSN4MU9hfHLWrVVZd+U4fZDEvjIdEVOCJ6QsHUeluE03b5srVX/6dVvzQifB+aZIvp4TOzlv+I3L1qz' +
  'zYUeX7ZmVSziShzeADt49E84YrbJGo9+eNEYk9iCgNsMs1pcL3EpBdOym9rCoc3c6HD3l5ybokhRlRjgDakWiFJ9' +
  'OWR/etjbGBklZX/FfFAuuwxPYeg9ig6fO6nAHlVHsWLUojG7O+hqsafK0w0wMbIz0nl3adRXvD1mFoDg2T3OqgJv' +
  'vuP+OWuiMeQ+dGzfI0q6i+5B8600Qyqu/DMw1kKSCB6YA7Q+2QltNtmA2p6B8f9ArDv1cAIPZgCx7ioi9is8LA59' +
  'PgL8ZBIfRnA3IlyPYpifjN9jQJzb17WpHZwliq3g/cMIRuDv7OAscj2K7mkCxfS6HjFbdD63TCa5PPjZiNyYBCYT' +
  'bkN2ynIJ8ZY8jxBoF6Hcdiy0mVeA6MGiARYhyDOdeGqT4IhmtYkvqu7Dsk36D+czTPWq4cIuAAAAAElFTkSuQmCC';

const SHOWN = {
  from: 0,
  screen: [1920, 1080],
  ratio: 16 / 9,
  pictures: [{ x: 820, y: 940, width: 280, height: 43, png: LINE }],
};

export const DISC: PlayerSub[] = [
  {
    index: 0,
    language: 'eng',
    label: 'English',
    codec: 'pgs',
    url: `data:application/json,${encodeURIComponent(JSON.stringify({ shown: [SHOWN] }))}`,
    pictures: 60,
    selectable: true,
  },
];

export // The sample stills are cinematic and dark; this lifts one into the range a snow /
// daylight scene sits in.
const BRIGHT = { opacity: 0.95, filter: 'brightness(2.4) saturate(0.9)' } as const;
