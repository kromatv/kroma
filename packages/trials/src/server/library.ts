import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run } from '../run';

interface Title {
  name: string;
  year: number;
  genre: string;
  hue: string;
}

/** The film every app plays first: H.264 and AAC, two sounds, two subtitles. */
export const PLAIN_FILM: Title = {
  name: 'Paper Boats',
  year: 2019,
  genre: 'Adventure',
  hue: '0x0b3954:0x087e8b',
};

/** A film few devices read as it is: 10-bit H.265 with DTS sound, in a Matroska file. */
export const HARD_FILM: Title = {
  name: 'Night Harbour',
  year: 2021,
  genre: 'Thriller',
  hue: '0x1b1b3a:0x693668',
};

/** A film whose picture most devices read and whose sound few do: H.264 with one whole picture every
 * ten seconds, and DTS 5.1 that changes note every second, in a Matroska file. */
export const CONVERTED_FILM: Title = {
  name: 'Aurora Station',
  year: 2023,
  genre: 'Science Fiction',
  hue: '0x0f2027:0x2c7744',
};

/** The same in 1080p, for the computers, which play all of it by themselves until somebody chooses a
 * smaller picture. */
export const SHARP_FILM: Title = {
  name: 'The Quiet Engine',
  year: 2022,
  genre: 'Science Fiction',
  hue: '0x232526:0x6b7b8c',
};

/** The series every app opens: two seasons, of three episodes and one. */
export const SERIES: Title = {
  name: 'Lighthouse Keepers',
  year: 2022,
  genre: 'Drama',
  hue: '0x3d2c2e:0xc26e4b',
};

const OTHER_FILMS: readonly Title[] = [
  { name: 'The Long Way Home', year: 2018, genre: 'Drama', hue: '0x42275a:0x734b6d' },
  { name: 'Copper Moon', year: 2020, genre: 'Western', hue: '0x5a3f37:0x2c7744' },
  { name: 'Salt and Honey', year: 2024, genre: 'Romance', hue: '0x833ab4:0xfcb045' },
  { name: 'Seven Bridges', year: 2017, genre: 'Comedy', hue: '0x134e5e:0x71b280' },
  { name: 'Winter Radio', year: 2016, genre: 'Mystery', hue: '0x141e30:0x243b55' },
  { name: 'Glass Orchard', year: 2015, genre: 'Fantasy', hue: '0x1f4037:0x99f2c8' },
  { name: 'Every Second Sunday', year: 2014, genre: 'Comedy', hue: '0xb24592:0xf15f79' },
  { name: 'Marigold Street', year: 2023, genre: 'Romance', hue: '0xc04848:0x480048' },
  { name: 'Low Tide', year: 2019, genre: 'Thriller', hue: '0x005c97:0x363795' },
  { name: 'A Map of Rain', year: 2021, genre: 'Adventure', hue: '0x334d50:0xcbcaa5' },
  { name: 'Kite Season', year: 2020, genre: 'Family', hue: '0xe65c00:0xf9d423' },
  { name: 'The Last Gallery', year: 2018, genre: 'Mystery', hue: '0x3a1c71:0xd76d77' },
  { name: 'Yellow Ferry', year: 2017, genre: 'Drama', hue: '0x614385:0x516395' },
];

/** How many films and series the library holds. */
export const TITLES = OTHER_FILMS.length + 5;

const EPISODES = ['S01E01', 'S01E02', 'S01E03', 'S02E01'];
/** How long the films that are moved through last, in seconds. */
export const FILM_SECONDS = 600;
const EPISODE_SECONDS = 90;
const OTHER_SECONDS = '120';

// Above the buttons a player puts in the middle of the picture, and the cards at its foot.
const CLOCK = "drawtext=text='%{pts\\:hms}':fontcolor=white:fontsize=h*0.156:x=(w-tw)/2:y=h*0.17";
const BALL = "drawtext=text='o':fontcolor=orange:fontsize=h*0.11:x=mod(t*w*0.094\\,w):y=h*0.55";

function picture(size: string, rate: number): readonly string[] {
  return ['-f', 'lavfi', '-i', `color=c=0x16202a:size=${size}:rate=${rate},${CLOCK},${BALL}`];
}

const PICTURE = picture('640x360', 12);
const LOW_SOUND = ['-f', 'lavfi', '-i', 'sine=frequency=330'];
const HIGH_SOUND = ['-f', 'lavfi', '-i', 'sine=frequency=550'];
const H264 = [
  '-c:v',
  'libx264',
  '-preset',
  'ultrafast',
  '-crf',
  '32',
  '-g',
  '24',
  '-pix_fmt',
  'yuv420p',
];
const SPACED_H264 = [
  ...'-c:v libx264 -preset veryfast -crf 30 -bf 3 -g 9999 -sc_threshold 0'.split(' '),
  '-force_key_frames',
  'expr:gte(t,n_forced*10)',
];
const NOTE = '0.25*sin(2*PI*(400+40*mod(floor(t)\\,30))*t)';
const NOTES = `aevalsrc=exprs=${[NOTE, NOTE, NOTE, 0, NOTE, NOTE].join('|')}:s=48000:c=5.1`;
const H265 = ['-c:v', 'libx265', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p10le'];
const TWO_SOUNDS = ['-map', '0:v', '-map', '1:a', '-map', '2:a'];
const LANGUAGES = ['-metadata:s:a:0', 'language=eng', '-metadata:s:a:1', 'language=fra'];

function ffmpeg(...args: readonly string[]): void {
  run('ffmpeg', ['-v', 'error', '-y', ...args]);
}

function nfo(root: string, { name, year, genre }: Title): string {
  return [
    `<${root}>`,
    `<title>${name}</title><year>${year}</year><genre>${genre}</genre>`,
    `<plot>${name} is a test title. Somebody leaves, somebody stays, and a boat comes back.</plot>`,
    '<actor><name>Ada Marsh</name><role>Ines</role></actor>',
    '<actor><name>Theo Lind</name><role>Marek</role></actor>',
    `</${root}>`,
  ].join('\n');
}

function artwork(folder: string, { name, hue }: Title): void {
  const [from, to] = hue.split(':');
  const paint = (size: string, words: string, file: string): void => {
    const ground = `gradients=size=${size}:c0=${from}:c1=${to}:duration=1`;
    ffmpeg('-f', 'lavfi', '-i', ground, '-vf', words, '-frames:v', '1', join(folder, file));
  };
  const title = `drawtext=text='${name}':fontcolor=white:fontsize=52:x=(w-tw)/2:y=h*0.72`;
  paint('600x900', title, 'poster.jpg');
  paint('1920x1080', 'null', 'fanart.jpg');
}

function clock(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(11, 23).replace('.', ',');
}

function subtitles(seconds: number, line: string): string {
  const cues = Array.from({ length: Math.floor(seconds / 4) }, (_, at) => {
    const start = at * 4;
    return `${at + 1}\n${clock(start)} --> ${clock(start + 3.5)}\n${line} ${start}\n`;
  });
  return cues.join('\n');
}

function folderOf(root: string, { name, year }: Title): string {
  const folder = join(root, `${name} (${year})`);
  mkdirSync(folder, { recursive: true });
  return folder;
}

function plainFile(file: string, seconds: number): void {
  const length = ['-t', String(seconds)];
  const sound = ['-c:a', 'aac', '-ac', '2'];
  ffmpeg(
    ...PICTURE,
    ...LOW_SOUND,
    ...HIGH_SOUND,
    ...length,
    ...TWO_SOUNDS,
    ...H264,
    ...sound,
    ...LANGUAGES,
    file,
  );
}

function hardFile(file: string): void {
  const sound = ['-c:a', 'dca', '-strict', '-2', '-ac', '6', '-ar', '48000'];
  ffmpeg(...PICTURE, ...LOW_SOUND, '-t', '300', ...H265, ...sound, file);
}

function convertedFile(file: string, shown: readonly string[]): void {
  const length = ['-t', String(FILM_SECONDS)];
  const made = [...SPACED_H264, '-pix_fmt', 'yuv420p', '-c:a', 'dca', '-strict', '-2'];
  const sounds = ['-map', '0:v', '-map', '1:a', '-map', '1:a', ...LANGUAGES];
  ffmpeg(...shown, '-f', 'lavfi', '-i', NOTES, ...sounds, ...length, ...made, '-b:a', '768k', file);
}

function addFilm(films: string, title: Title, make: (base: string) => void): string {
  const folder = folderOf(films, title);
  const base = join(folder, `${title.name} (${title.year})`);
  make(base);
  writeFileSync(join(folder, 'movie.nfo'), nfo('movie', title));
  artwork(folder, title);
  return base;
}

function addSeries(root: string): void {
  const folder = folderOf(root, SERIES);
  writeFileSync(join(folder, 'tvshow.nfo'), nfo('tvshow', SERIES));
  artwork(folder, SERIES);
  const first = join(folder, `${SERIES.name} - S01E01.mp4`);
  plainFile(first, EPISODE_SECONDS);
  for (const episode of EPISODES.slice(1)) {
    const file = join(folder, `${SERIES.name} - ${episode}.mp4`);
    ffmpeg('-i', first, '-map', '0', '-c', 'copy', '-metadata', `title=${episode}`, file);
  }
}

/** Makes the library the trials run on: seventeen films and a series, with their
 * posters, their files of facts and their subtitles. Nothing is downloaded. */
export function makeLibrary(root: string): void {
  const films = join(root, 'Films');
  const base = addFilm(films, PLAIN_FILM, (to) => plainFile(`${to}.mp4`, FILM_SECONDS));
  writeFileSync(`${base}.en.srt`, subtitles(FILM_SECONDS, 'The boat is at'));
  writeFileSync(`${base}.fr.srt`, subtitles(FILM_SECONDS, 'Le bateau est à'));
  addFilm(films, HARD_FILM, (to) => hardFile(`${to}.mkv`));
  addFilm(films, CONVERTED_FILM, (to) => convertedFile(`${to}.mkv`, PICTURE));
  addFilm(films, SHARP_FILM, (to) => convertedFile(`${to}.mkv`, picture('1920x1080', 24)));
  const copied = ['-t', OTHER_SECONDS, '-i', `${base}.mp4`, '-map', '0', '-c', 'copy'];
  for (const title of OTHER_FILMS) {
    const named = ['-metadata', `title=${title.name}`];
    addFilm(films, title, (to) => ffmpeg(...copied, ...named, `${to}.mp4`));
  }
  addSeries(join(root, 'Series'));
}
