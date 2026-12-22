import type { NamingFieldKey } from './naming-fields';

interface NamingToken {
  token: string;
  example: string;
}

export interface NamingTokenGroup {
  titleKey: string;
  tokens: readonly NamingToken[];
}

interface NamingTokenCatalog {
  presets: readonly (readonly string[])[];
  groups: readonly NamingTokenGroup[];
}

const QUALITY: NamingTokenGroup = {
  titleKey: 'naming.grpQuality',
  tokens: [
    { token: '{Quality Full}', example: 'Bluray-1080p Proper' },
    { token: '{Quality Title}', example: 'Bluray-1080p' },
  ],
};

const MEDIA_INFO: NamingTokenGroup = {
  titleKey: 'naming.grpMediaInfo',
  tokens: [
    { token: '{MediaInfo VideoCodec}', example: 'x265' },
    { token: '{MediaInfo VideoBitDepth}', example: '10' },
    { token: '{MediaInfo VideoDynamicRange}', example: 'HDR' },
    { token: '{MediaInfo AudioCodec}', example: 'DTS' },
    { token: '{MediaInfo AudioChannels}', example: '5.1' },
    { token: '{MediaInfo AudioLanguages}', example: '[EN+FR]' },
    { token: '{MediaInfo SubtitleLanguages}', example: '[FR]' },
  ],
};

const RELEASE_GROUP: NamingTokenGroup = {
  titleKey: 'naming.grpReleaseGroup',
  tokens: [{ token: '{Release Group}', example: 'RlsGrp' }],
};

const MOVIE: NamingTokenCatalog = {
  presets: [
    ['{Movie Title}', '({Release Year})', '{Quality Full}'],
    [
      '{Movie CleanTitle}',
      '({Release Year})',
      '[{MediaInfo VideoDynamicRange}]',
      '{Quality Full}{-Release Group}',
    ],
  ],
  groups: [
    {
      titleKey: 'naming.grpMovie',
      tokens: [
        { token: '{Movie Title}', example: "Movie's Title" },
        { token: '{Movie CleanTitle}', example: 'Movies Title' },
        { token: '{Movie TitleThe}', example: "Movie's Title, The" },
        { token: '{Movie TitleFirstCharacter}', example: 'M' },
        { token: '{Release Year}', example: '2010' },
      ],
    },
    {
      titleKey: 'naming.grpMovieId',
      tokens: [
        { token: '{ImdbId}', example: 'tt12345' },
        { token: '{TmdbId}', example: '123456' },
      ],
    },
    QUALITY,
    MEDIA_INFO,
    RELEASE_GROUP,
    {
      titleKey: 'naming.grpEdition',
      tokens: [{ token: '{Edition Tags}', example: 'IMAX' }],
    },
  ],
};

const SERIES: NamingTokenCatalog = {
  presets: [
    ['{Series Title}', '-', 'S{season:00}E{episode:00}', '-', '{Episode Title}', '{Quality Full}'],
  ],
  groups: [
    {
      titleKey: 'naming.grpSeries',
      tokens: [
        { token: '{Series Title}', example: 'Series Title' },
        { token: '{Series CleanTitle}', example: 'Series Title' },
        { token: '{Series TitleThe}', example: 'Series Title, The' },
        { token: '{Series TitleFirstCharacter}', example: 'S' },
        { token: '{Release Year}', example: '2008' },
      ],
    },
    {
      titleKey: 'naming.grpEpisode',
      tokens: [
        { token: '{season:00}', example: '01' },
        { token: '{episode:00}', example: '05' },
        { token: '{Episode Title}', example: 'Episode Title' },
      ],
    },
    QUALITY,
    MEDIA_INFO,
    RELEASE_GROUP,
  ],
};

/** The tokens each pattern may hold, and whole-pattern presets as the parts a
 *  separator joins. */
export const TOKEN_CATALOGS: Readonly<Record<NamingFieldKey, NamingTokenCatalog>> = {
  movieFolder: MOVIE,
  movieFile: MOVIE,
  seriesFolder: SERIES,
  seasonFolder: SERIES,
  episodeFile: SERIES,
};
