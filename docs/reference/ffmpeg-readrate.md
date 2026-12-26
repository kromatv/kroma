# Reading a film at a chosen speed with ffmpeg

What `-readrate` and the options beside it do, by version, and what
`server/crates/kroma-media/src/hls/pace.rs` passes because of it.

Sources: `fftools/ffmpeg_demux.c`, mostly `readrate_sleep`, at
[6.0](https://github.com/FFmpeg/FFmpeg/blob/n6.0/fftools/ffmpeg_demux.c),
[7.1](https://github.com/FFmpeg/FFmpeg/blob/n7.1/fftools/ffmpeg_demux.c),
[8.0.1](https://github.com/FFmpeg/FFmpeg/blob/n8.0.1/fftools/ffmpeg_demux.c),
[8.1](https://github.com/FFmpeg/FFmpeg/blob/n8.1/fftools/ffmpeg_demux.c) and
[8.1.3](https://github.com/FFmpeg/FFmpeg/blob/n8.1.3/fftools/ffmpeg_demux.c).
Measured on 2026-12-26 with Ubuntu's 6.1.1 and 8.0.1, and with KROMA's own
8.1.3.

| ffmpeg | `-readrate_initial_burst 60` | a film taken up with `-ss` and `-copyts` |
|---|---|---|
| before 6.1 | no such option | begins at once |
| 6.1 to 7.1 | a minute read at once | begins at once |
| 8.0, 8.0.1 | ignored | begins after as long as was skipped |
| 8.1 | a minute read at once | begins at once |

- 8.0 added `-readrate_catchup`, the speed at which an input that fell behind is
  read until it is back on time, 1.05 times `-readrate` unless told otherwise.
- In 8.0 the burst itself counts as falling behind, so it is read at that speed
  instead of at once.
- In 8.0 a stream no packet was read of yet counts as being at second 0 and
  behind. Its first packet, stamped 3600 under `-copyts`, is then 3600 seconds
  early, and ffmpeg sleeps for that long before it goes on.
- `-readrate_catchup 1000000000` puts both right on 8.0: the burst is read at
  once, a film taken up 14 000 seconds in begins at once, and past the burst it
  is read at `-readrate` as before.
- 8.1 leaves a stream alone while it is inside its burst, one with no packet yet
  included, and needs none of it.
