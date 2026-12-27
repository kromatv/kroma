# @kromatv/gl-film

Plays a film that the graphics chip draws from shaders. The brand intro is one
([`packages/ui/src/lib/brand/light`](../ui/src/lib/brand/light)).

A film is data ([`src/film.ts`](src/film.ts)): the shaders, the points they
draw, the steps of a frame, and every number that changes, for each of its
moments. JavaScript makes it once and hands it over, and a device then draws every frame
without it, on the threads in the table. A film goes by the clock: where a frame
comes late, those in between are left out, and nothing slows down.

```tsx
<GlFilmView film={film} begun={begunAt} mayEnd={isAppReady} onReady={begin} onEnd={done} onFail={done} />
```

| Platform | Player | Drawn on | Thread |
| --- | --- | --- | --- |
| Browser, desktop, Tizen and webOS web apps | `src/player.ts` | a canvas, WebGL 1 | the page's |
| Android, Android TV | `android/`, over `common/` | a `SurfaceView` | its own |
| iPhone, iPad, Apple TV | `ios/`, over `common/` | a `CAEAGLLayer` | its own |
| Samsung TV, native | `tizen/`, over `common/` | an Evas GL image | the main one |
| LG TV, native | `webos/`, over `common/` | a picture that Skia shows | the main one |

`common/` is C++ and reads the bytes that `src/pack.ts` writes. The two change
together, with a new version number in both; `src/pack.test.ts` compiles
`common/Film.cpp` and reads one with the other.

What a film may use, so that it plays on every television:

- GLSL ES 1.00, with `mediump` in the fragment shader. A uniform that both
  shaders read has the same precision in both.
- No more than 65,535 points in a body.
- One picture for each step to draw into. A picture that goes on past its edges,
  or that is kept in smaller sizes, has sides that are powers of two.

A player draws the hardest second of the film before it begins, and takes the
largest picture that the device can draw in time, of the screen's own size and
of a 4K one at most.
Where even the smallest one is far too slow, twice in a row, it calls `onFail`.

A graphics driver that fails on a film ends the whole app, at every start. So a
native player counts a start as lost, on the disk, before it touches the chip,
and forgets it when the film is taken down, or when somebody leaves the app, once
the app has gone on for two more seconds. Without that wait the count would never
grow: Android tells an app that crashes to leave the screen while it still runs.
After two lost starts in a row a player calls `onFail` at once, until the app is
updated ([`src/starts.ts`](src/starts.ts)). A browser keeps nothing on the disk
in time, so `src/player.ts` does not count.

What goes wrong on the thread of a player, a missing context or a window that is
gone, calls `onFail` too. The thread of the app never waits for the chip to take
the film in: on Android it waits a quarter of a second at most, when the window
goes while a picture is being drawn.

On Android the film lies over the whole window, a splash screen included, so it
shows nothing of its own until it begins. An app that keeps its splash screen up
by itself mounts the film after `takeLaunchScreen()` came back: the chip is too
busy with a film for Android to hand the splash screen over in time
([why](../../docs/reference/android-splash-hand-over.md)).
