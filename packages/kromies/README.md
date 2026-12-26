# @kromatv/kromies

The Kromies, KROMA's mascots, drawn live in 3D with React Three Fiber: the ring
of the logo in plush, with a face, two arms and two feet.

```tsx
import { Kromie } from '@kromatv/kromies';

<Kromie.Root who="coco" mood="joy" move="wave">
  <Kromie.Cap />
  <Kromie.Popcorn />
</Kromie.Root>
```

A Kromie fills the box it is given, so its size comes from `className`. Its eyes
and its head follow the pointer, wherever it is on the page.

| Prop | Values |
|---|---|
| `who` | `coco` `pop` `kiwi` `azu` `indi` `vio`: the ring colour of its arms and feet |
| `mood` | one of 40 faces, below |
| `move` | one of 74 moves, below. Defaults to `breathe` |
| `label` | what a screen reader is told. Without it the picture is decoration |
| `paused` | holds it still, for a page that nobody sees |
| `fallback` | drawn until it is there, and where there is no WebGL 2: a picture of the same thing |

A new mood or a new move grows out of the one before it. Change the prop, and
nothing else.

### Moods

- glad: `calm` `happy` `joy` `laugh` `delighted` `proud` `tickled` `singing` `star` `wink`
- fond: `love` `kiss` `shy` `puppy` `purr` `kitty`
- playful: `cheeky` `silly` `smug` `yum` `determined`
- quiet: `think` `zen` `sleepy` `tired` `bored` `yawn`
- uneasy: `wow` `shock` `scared` `nervous` `confused` `suspicious` `dizzy` `ouch`
- unhappy: `sad` `cry` `tears` `angry` `grumpy`

### Moves

- everyday: `breathe` `stand` `wave` `cheer` `dance` `juggle` `think` `sit`
- joys: `clap` `hop` `hurray` `victory` `flex` `salute` `hug` `heart` `kiss` `blush` `peekaboo`
- dances: `disco` `twist` `hula` `robot` `slide` `charleston` `jacks` `pump` `rally` `roll` `strut`
- music: `sing` `riff` `drum` `conduct`
- pastimes: `munch` `sip` `play` `present` `hush` `yawn` `bask` `doze` `meditate`
- sorrows: `droop` `sulk` `sob` `slump` `stomp` `facepalm` `fidget` `quiver` `tremble` `hide`
  `gasp` `reel` `shrug` `ache`
- fun: `aim` `chicken` `dab` `glide` `swim` `lurch` `sneak` `reign` `paws` `rub` `wiggle` `sneeze`
- in a seat: `lounge` `groove` `hail` `marvel` `nap`

`sit`, `bask`, `doze` and `meditate` are for the ground. The last five are for a seat with arms: its
back against it, its hands on the arms, and its legs over the edge. The cushion is where the ground
would be, 21 cm from the backrest to the edge, and the arms are 15 cm above it, 74 cm from one to
the other. There it swings its feet (`lounge`), beats time to music (`groove`), waves
(`hail`), looks out of a window on its left (`marvel`) or sleeps (`nap`).

## What it wears and holds

Each thing is a part, written as a child:

- on its head: `Cap` `Beanie` `Crown` `PartyHat` `Bow` `Leaf` `Headphones`
- on its face: `Glasses` `CinemaGlasses` `Shades`
- under its face: `BowTie`
- on its back: `Cape`
- in its left hand: `Balloon` `Clapper` `Coconut` `Cupcake` `IceCream` `MagnifyingGlass` `Phone`
  `Pizza` `Popcorn` `Remote` `Tablet` `Trophy` `Wand`
- in its right hand: `Microphone`
- in both: `Camera` `Gamepad` `Heart` `Mug`
- on the ground beside it: `Laptop`
- in the air around it: `Confetti` `Hearts` `Notes` `Question` `Snooze` `Sparkles` `Stars` `Steam`

What it holds goes where its hand goes. Some moves have a place for it: `present`, `munch`,
`bask`, `rub` and `sneak` in the left hand, `sing` in the right one, `play`, `sip` and `heart` in
both. In any other move that arm holds it out. Give it one thing to hold.

## What it juggles

With the move `juggle`, it throws whatever is written in `Kromie.Juggled` from hand
to hand:

```tsx
<Kromie.Root move="juggle">
  <Kromie.Juggled waits={placeOnTheRing} onTurn={setJuggled}>
    {icons.map((icon) => <Tile key={icon} icon={icon} />)}
  </Kromie.Juggled>
</Kromie.Root>
```

Each child is a three.js object about 20 cm wide, round its own middle. Three are in
the air at the same time. With more than three, each one comes in from where it
`waits`, is thrown three times and goes back, so all of them get their turn. `onTurn`
says which ones are juggled now.

## Several together

One canvas for all of them. A `Kromie.Root` inside a `Kromie.Stage` draws there
instead of opening a canvas of its own:

```tsx
<Kromie.Stage label="Three Kromies watching a film">
  <Kromie.Root who="azu" />
  <Kromie.Root who="pop" mood="laugh"><Kromie.Popcorn /></Kromie.Root>
  <Kromie.Root who="vio" mood="love" />
</Kromie.Stage>
```

They stand side by side in the order they are written, and the camera steps back
until all of them fit.

## In a scene of your own

`Kromie.Set` lets Kromies stand in a React Three Fiber canvas that you own, each in
the group that puts it in its place. It brings no camera and no light: `Kromie.Lights`
are the ones of the stage. `lamps` says how strong the light behind them is, from 0. A
Kromie has 90,000 hairs and draws only those its size on the screen has pixels for: half
as tall, a quarter of the hairs. The rest is painted on the skin under them. On a dark stage a `<Kromie.Halo />` inside a Kromie
shows its lamps as a glow around its ring.

```tsx
<Canvas flat>
  <Kromie.Lights />
  <Sofa />
  <Kromie.Set lamps={0.7}>
    <group position={[0, 0.4, 0]}>
      <Kromie.Root who="coco" move="sit" />
    </group>
  </Kromie.Set>
</Canvas>
```

## In an app

The same parts draw in a React Native app, on the phone's GPU through `expo-gl`.
Four things differ from a page:

- It needs a box with a size, since `className` is for a page: put it in a
  `View` and it fills it.
- It looks at the finger while one is on it, and ahead otherwise.
- It plants 45,000 hairs, which is every hair a box of 240 points has pixels
  for, and opens in half the time.
- It follows the phone. `fallback` stays until the first live frame is on
  screen, a slow phone draws half as many, and one that still cannot keep up
  goes back to `fallback`.

```tsx
<View style={{ width: 240, height: 240 }}>
  <Kromie.Root who="coco" move="munch" paused={!focused} fallback={picture}>
    <Kromie.Popcorn />
  </Kromie.Root>
</View>
```

`paused` holds it still. Set it while another page is over this one: an app
keeps that page, and a Kromie nobody sees would go on drawing. In the background
and for a reader who asked for less motion it stops on its own.

What you write inside it is drawn by React Three Fiber, so it reads no context
of the app around it.

Leave `Phone`, `Tablet` and `Laptop` to a page: the film on their screen is a
picture inside the model, which an app cannot read.

The client installs `expo-gl`, `expo-asset` and `expo-file-system`, and wraps its
Metro config with `withKromies` from `clients/expo-build/kromies-metro.ts`. What
`expo-gl` can and cannot do is in
[`docs/reference/expo-gl.md`](../../docs/reference/expo-gl.md).

## What it costs

three.js and the body are about 0.9 MB before compression, so load the package
where it is used:

```tsx
const Mascot = lazy(() => import('./mascot.component'));
```

Every accessory is a file of its own, fetched when it is first worn. The stage
stops drawing off the screen, and holds still for a reader who asked for less
motion.

A page that shows one Kromie doing one thing does not need any of this:
`apps/www/src/assets/kromies` has them as animated pictures.

## How it is made

| Folder | What |
|---|---|
| `anatomy/` | sizes and colours |
| `feeling/` | a mood as numbers, and the way from one to the next |
| `move/` | a move as directions of the limbs, weight and steps over time |
| `rig/` | those as turns of the skeleton's bones, with the feet kept on the ground and each thing in its hand |
| `skin/` | the plush: every hair of it, in one draw call, and the face, drawn by the shader |
| `stage/` | the canvas, its lights, and where the camera stands |
| `air/` | what floats around it: where each piece is at one moment |
| `parts/` | the components |

To add a mood, add a line to `feeling/moods.ts`. To add a move, write one file
beside `move/wave.ts` and name it in `move/moves.ts`: it says where the weight
is and which foot is lifted, and the rig bends the legs. At least one foot stays
on the ground, and the tests check it. `hands()` in `move/hands.ts` takes two places of the body
instead of directions: the arms grow and come round to the front to get there. A move with
`holds` keeps that hand for what it holds.

Charleston, jacks, pump, rally, roll and strut follow clips of people from
[Mesh2Motion](https://mesh2motion.org), which are in the public domain.

To add an accessory, model it on the resting body, export it as a `.glb` in
`assets/`, and give it a part in `parts/clothes.component.tsx` or
`parts/held.component.tsx`, where it is placed from the hand. A material called `fluff` becomes fur, for a pompom
or a cuff.

A `.glb` here is packed with `EXT_meshopt_compression`, and each of its meshes holds
a few lighter ones of itself for far away. They are parts of one index over the same
corners, from the finest to the lightest, named in the `extras` of the primitive:

```json
{ "levels": [{ "start": 0, "count": 3786, "error": 0.0002 }, { "start": 3786, "count": 2160, "error": 0.0008 }] }
```

`error` is how far that mesh is from the real surface, in metres. `skin/levels.ts`
draws the lightest one that is less than half a pixel off. The hairs are planted on
the finest. A model without `levels` works too, and is always drawn whole.
