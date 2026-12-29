# What a new SDK breaks

A release of `@kromatv/sdk` that takes something away from a module has a
section here: what is gone, and what to write instead. `kroma upgrade` prints
the sections between the version you had and the one it installs.

An installed module keeps its own code, but its pages draw with the packages of
the server and of the app that open them. So a function that is gone from the
SDK is gone for a published page as well, once the server is updated.

You are never forced to move. Every release stays on npm, and
[`kroma upgrade --to`](upgrading.md#choose-the-version) goes back to one.

## 0.1.41

**A style has one value per key.** A value for each screen size or for each
state, the `_hover` keys and the `states` prop of a control become blocks in
`styles()`, after the plain styles. It holds for every key, such as `flex` or
`alignItems`, and for the props of `Box`, `Text` and the other parts.

```tsx
// before
<Focusable
  style={{ p: { base: 12, md: 16 }, bg: 'surface1' }}
  states={{ hover: { bg: 'surface2' } }}
/>;

// now
const s = styles({
  card: {
    p: 12,
    bg: 'surface1',
    ':hover': { bg: 'surface2' },
    '@md': { p: 16 },
  },
});
<Focusable style={s.card} />;
```

`kroma check` names each place. A published page keeps its look, since the kit
still reads the earlier values and `_hover`, except for what it gave `states`.

**`ChoiceList.Root` has no `gap` any more.** Its cards keep the same distance on
every page.

**Two sizes are gone** from `fontSizes`: `browseTitle` and `tileTitle`. Write a
`Text` with the `variant` of the text's role instead of a size.

**`KromaIntro` is gone** from the kit, with `KromaIntroProps`. The app plays its
own intro when it opens, and a page has no reason to.

**`formatBuildDate` is gone** from `@kromatv/core`. An account now chooses between
12-hour and 24-hour time, and `useFormat()` of `@kromatv/ui` knows which: `stamp`
writes a date with its time, the new `time` a time of day alone. Use them in place
of `toLocaleTimeString` too.

**Functions nothing in KROMA used any more are gone.** No official module used
one.

| Gone | Instead |
| --- | --- |
| `pinRule`, `isPin` | `/^\d{4}$/.test(pin)` |
| `personDisplayName`, `creditsPerson` | the `name` in the title's `cast` and `crew` |
| `genreGlyph` | `genreGlyphOfSlug`, with the genre's slug |
| `NOTIFICATION_DAY_LABEL` | `t('notifications.groupToday')`, `groupYesterday` and `groupEarlier` |
| `activeCueText` | `cueTextAt`, which needs no index to start from |
| `canSeamlessAudioSwitch` | nothing: the player decides |
| `useTrailerPreparation` | `useTrailerStream`, from `@kromatv/core/react` |
| `TrailerState` | `TrailerPreparation['status']`, from `@kromatv/client/trailers` |
| `GoogleCastTextTrack` | nothing: the server sends the subtitles |
| `notificationData`, `EventWithData`, `MediaAddedData`, `MediaEpisodeData`, `ReportEventData`, `JobFailedData`, `KnownSubjectKind` | the notification's `data`, parsed with a schema of yours |

**A search and a person's titles come as cards.** `client.media.search` and
`client.media.people` give each film and episode as a `MediaCard`: the title,
its picture, its languages, and the series, season and number of an episode.
`client.media.item(id)` reads the rest: the files, the tracks and the cast.
`EpisodeHit` is gone, and `SearchHit` says what both answer with.

**A glass of your own** given to `configureKit` or `KitProvider` now also
receives `kind`, a pane or a lens.
