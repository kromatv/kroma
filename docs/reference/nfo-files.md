# The .nfo file kept beside the media

The file names and the tags other media servers read from an `.nfo` file, which
KROMA follows so a library moved from one of them keeps its text and its
matches ([`docs/spec/library/README.md`](../spec/library/README.md), LIB-84,
LIB-85, LIB-89, LIB-92, LIB-102 to LIB-104 and LIB-126).
Read 2026-11-24, a season's file 2026-12-15, `<tag>` 2026-12-18,
`<namedseason>` and `<seasonplot>` 2026-12-28.

## Sources

- **K**: Kodi, [NFO files/Movies](https://kodi.wiki/view/NFO_files/Movies),
  [NFO files/TV shows](https://kodi.wiki/view/NFO_files/TV_shows),
  [NFO files/Episodes](https://kodi.wiki/view/NFO_files/Episodes) and
  [NFO files/Combination](https://kodi.wiki/view/NFO_files/Combination), and
  for `<tag>` its source,
  [`VideoInfoTag.cpp`](https://github.com/xbmc/xbmc/blob/master/xbmc/video/VideoInfoTag.cpp),
  which splits each list tag at the item separator of `AdvancedSettings.cpp`,
  and reads and writes `<namedseason>` and `<seasonplot>`.
- **J**: Jellyfin, [Local .nfo metadata](https://jellyfin.org/docs/general/server/metadata/nfo).
  Local metadata always comes before a remote provider such as TMDb.
- **P**: Plex, [Using NFO metadata files with Plex](https://support.plex.tv/articles/using-nfo-metadata-files-with-plex/).
  Plex Media Server 1.43.1 and later, through its Plex NFO Movie and Plex NFO
  Series agents.

## Where the file is

| Title | Name and place | Source | KROMA |
| --- | --- | --- | --- |
| Film | `<video name>.nfo` beside the video | K, J, P | read |
| Film | `movie.nfo` in the film's own folder | J, P (K behind a setting) | read when the folder holds no other title |
| Film on a DVD | `VIDEO_TS.nfo` | J | not read |
| Show | `tvshow.nfo` in the show's folder, above its seasons | K, J, P | read when the folder holds no other show |
| Season | `season.nfo` in the season's own folder | J | read when the folder is named as a season, as `Season 01`, and holds no episode of another season |
| Episode | `<video name>.nfo` beside the episode | K, J, P | read |

## What is in it

An XML document saved as UTF-8 (K, P). Its root is `<movie>` for a film and
`<tvshow>` for a show, and each field is a child of the root.

| Tag | What | Source | KROMA |
| --- | --- | --- | --- |
| `<title>` | The name | K, J, P | read |
| `<plot>` | The summary | K, J, P | read |
| `<premiered>` | The release date, `yyyy-mm-dd` | K, J, P | read as the release date, which gives the year; one that is no day gives its year alone |
| `<year>` | The year. K deprecated it in v17 and reads `<premiered>` alone from v20 | K, J | read when there is no `<premiered>` |
| `<genre>` | One genre a tag, repeated for each | K, J, P | read |
| `<sorttitle>` | The name the title sorts under; the name shown stays `<title>` | K, J, P | read |
| `<originaltitle>` | The title in its own language | K, J, P | read; shown under the title when the two differ |
| `<tagline>` | The tagline | K, J, P | read; shown above the summary |
| `<director>` | One director a tag, repeated for each | K, J | read; replaces the provider's directors, and a show's creators; a name the provider did not give leads to the page of the best known person TMDB has under it (LIB-99) |
| `<credits>`, `<writer>` | One writer a tag, repeated for each. K keeps its writers in `<credits>` (`VideoInfoTag.cpp`). J reads both and splits a tag at `/` (`BaseNfoParser.cs`) | K, J | read, both, each tag split at `/`, a name in both once; replaces the provider's writers and the rest of its crew but the directors; a name the provider did not give leads to the page of the best known person TMDB has under it (LIB-127). None of the three keeps a producer or a composer |
| `<studio>` | One studio a tag, repeated for each: a film's production company, a show's network | K, J | read; replaces the provider's studios (LIB-100) |
| `<country>` | One country a tag, repeated for each, that made the title. J also splits a tag at `/` | K, J | read, each tag split at `/`; a country's name or its ISO 3166 code; replaces the provider's countries (LIB-102) |
| `<originallanguage>` | The language the title was made in, as a language tag such as `ja` | K | read; replaces the provider's original language (LIB-102). A tag KROMA does not know is not read |
| `<runtime>` | How long the title runs, in minutes. J reads the number before a space | K, J | read: the digits it starts with, up to 1440. A film shows it in place of its file's length, a show as the length of one episode (LIB-102) |
| `<tag>` | One tag a tag, repeated for each: a word the title is filed under. J: "multiple tags allowed". K also splits a tag at its item separator, ` / ` unless set otherwise | K, J | read, one tag a tag as J reads it, each once whatever its case, up to 50; the title's only tags, since the provider gives none (LIB-104) |
| `<mpaa>` | The age rating. K: "Country specific mpaa rating system". P: "Content rating (e.g. PG-13, R)". None of the three says how to write the country | K, J, P | read; replaces the provider's rating, and profiles with an age limit go by it. A label after its country and `-`, `:`, `/` or a space (`FR-12`, `de/16`) is that country's. A label alone, after an optional `Rated ` (`PG-13`, `Rated R`), is every country's whose system has it. A label no system has, or one that means no rating, such as `NR`, is not read |
| `<actor>` | One actor a tag, repeated for each, holding `<name>`, `<role>`, `<order>` and `<thumb>`. K: "The <order> tag determines where in the list the actor will appear", 0 first | K, J, P | read: `<name>` and `<role>`, in the order `<order>` gives, then the actors with none in the order of the file; replaces the provider's cast, and a name the provider also gave keeps their picture and page; any other name gets the picture and page of the best known person TMDB has under it (LIB-99). `<thumb>` is not read |
| `<uniqueid type="tmdb">` | The title's TMDB id. A file may hold one `<uniqueid>` for each provider, `type` naming it | K, J, P | read, whatever the case of `type`; the title is matched to that id |
| `<tmdbid>` | The title's TMDB id, on a tag of its own | J | read when there is no `<uniqueid type="tmdb">` |
| `<uniqueid type="imdb">`, `<uniqueid type="tvdb">` | The title's id on IMDb, as `tt` and at least seven digits, or on TheTVDB | K, J, P | read, whatever the case of `type`; used when the file names no TMDB id |
| `<imdbid>`, `<tvdbid>` | The same ids, on tags of their own | J | read when there is no `<uniqueid>` of that type |
| `<id>` | K: "Do not use", a tag Kodi generates. P: the provider id when there is no `<uniqueid>` | K, P | not read |

A combination file holds the XML document followed by a link to a provider's
page (K). KROMA reads the document, and takes the TMDB id from the link when
the document names none: `themoviedb.org/movie/<id>` for a film,
`themoviedb.org/tv/<id>` for a show. It takes the IMDb id from
`imdb.com/title/<id>`, for a film or a show, the same way. A file that holds
such a link alone gives the id and no text. A link to another provider, or a
root of another kind, gives nothing.

A TMDB id in the file comes behind a match fixed by hand, an acquisition's id
and an import's identity, and before matching by the name.

A file that names no TMDB id but an IMDb or a TheTVDB one makes KROMA ask
TMDB which title that id is, the IMDb id first, as for an import's identity
that names no TMDB id. The answer is kept until the file changes. It comes
behind a TMDB id an import names and behind an import's own IMDb or TheTVDB
id, and a file TMDB knows nothing about leaves the title to be matched by its
name.

The text the file holds comes before the provider's, in every language, whether
or not the title was matched, as local metadata does in Jellyfin (J). What a
person writes with **Edit info** comes before the file.

## An episode's file

Its root is `<episodedetails>` (K). KROMA reads `<title>`, `<plot>` and
`<aired>`, the day the episode first aired as `yyyy-mm-dd`, which K gives as
the episode's own date and J writes for an episode alone. `<premiered>` in an
episode's file is the show's (K) and is not read. A `<uniqueid>` in it is passed
over: the episode is recognized through its show. Kodi up to v21 wrote a file
for several episodes as one `<episodedetails>` after another, and v22 no longer
reads one (K); KROMA reads the first.

The text comes before the provider's in every language, as a film's does. What
a person writes with **Edit info** on the episode's row comes before the file.

## A season's file

Its root is `<season>` (J). KROMA reads two tags:

| Tag | What | Source | KROMA |
| --- | --- | --- | --- |
| `<title>` | The season's name | J | read, unless it only numbers the season, as `Season 1` or `Saison 01`: the file Jellyfin writes holds such a name, and the reader's own "Season 1" in their language says the same |
| `<seasonname>` | The season's name | J | read when there is no `<title>`, the same way |
| `<plot>` | The season's summary | J | read |
| `<seasonnumber>` | The season's number | J | not read: the season is the one its folder and its episodes name |

A show's own file, `tvshow.nfo`, may name its seasons instead, one tag for each
season, whose `number` attribute says which, 0 for the specials:

| Tag | What | Source | KROMA |
| --- | --- | --- | --- |
| `<namedseason number="1">` | The season's name | K, J | read where `season.nfo` gives no name, unless it only numbers the season |
| `<seasonplot number="1">` | The season's summary. K added it in v22 | K | read where `season.nfo` gives no `<plot>` |

A tag with no `number`, or one that is not a number, is passed over.

The text comes before the provider's in every language, and a name the provider
gives that only numbers the season is not shown either. What a person writes
with **Edit season info** comes before the file.
