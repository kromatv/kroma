# Draw the module's icon

A module's icon is `icon.svg`, beside its `module.json`. KROMA shows it in the
Store, in the admin's list of modules and on the module's own page. This guide
covers the icon studio, the page that draws it, and the command that draws it
without a page.

## Before you begin

- A module project, such as the one [Write your first module](first-module.md)
  creates.
- In a repository that holds several modules, the command runs from its root
  with the module's folder: `bun run kroma icon modules/tv.acme.notes`.

## Draw it in the studio

In the module's folder, open the studio:

```bash
bun run kroma icon
```

Your browser opens on `http://localhost:4141`, with the icon the module has.
Each change is written to `icon.svg` a moment after you make it. The studio
stops with Ctrl+C.

With no module yet, run `bunx @kromatv/sdk icon` in any folder. The studio opens
on a new icon and writes no file: **Download** gives you its `icon.svg`, to put
beside a `module.json` later. Download it before you stop the studio.

- The left column holds what stands on the icon: an icon, one to three
  letters, or your own SVG.
- In the middle, drag the icon to move it, a corner to resize it and the knob
  above it to turn it. The arrow keys move it too. Below, the icon as the
  Store shows it.
- The right column holds the colours, the lines, the shadow, the light and the
  grain.

**Tabler** holds the icons KROMA itself is drawn with, about 6,000, and works
with no connection. **Brands** and **All sets** ask
[Iconify](https://iconify.design), which has more than 200,000 icons under
various licences: check the one you use before you publish the module.

An SVG pasted anywhere on the page goes on the icon. Its parts drawn in
`currentColor` take the icon's colour, and the others keep their own.

## Draw it while the module runs

`kroma dev` runs the studio beside the module and prints its address on a line
that starts with `icon`. Each change is then installed on the server in under a
second. Reload a KROMA page that is already open to see the new icon there.

## Draw it from the command line

With an option that says what to draw, the command changes the icon and exits:

```bash
bun run kroma icon --icon bell --ground iris
```

It changes only what you name, and keeps the rest of the icon as it was.

| Option | What it sets |
| --- | --- |
| `--icon` | an icon: `bell`, `bell-filled`, or an Iconify name such as `mdi:home` |
| `--letters` | one to three letters in place of an icon |
| `--drawing` | your own SVG file in place of an icon |
| `--ground` | a named ground, one colour, or two to six colours: `"#3F5EFB,#FC466B"` |
| `--angle` | which way the colours run, 0 to 360 |
| `--ink` | the colour of the icon |
| `--size` | the size of the icon, in percent, 5 to 150 |
| `--stroke` | the width of its lines, 0.25 to 4 |
| `--turn` | its tilt in degrees, -180 to 180 |
| `--shadow`, `--gloss`, `--grain` | each in percent |

The named grounds are `kroma`, `iris`, `berry`, `sunset`, `cherry`, `candy`,
`blush`, `grape`, `nebula`, `lavender`, `sky`, `ocean`, `deepsea`, `aurora`,
`forest`, `emerald`, `mint`, `citrus`, `gold`, `magma`, `dawn`, `royal`,
`steel`, `midnight`, `ember`, `halo`, `supernova`, `void`, `indigo`, `crimson`,
`graphite` and `paper`.

To find the name of an icon, search by what it shows:

```bash
bun run kroma icon --search "film"
```

## Draw it with another tool

`icon.svg` is an ordinary SVG, and any tool can write it. Draw it on a square
of 512 by 512 that is filled to its edges: KROMA rounds the corners. A registry
refuses an icon over 64 KB, and one that holds a script or loads anything from
elsewhere.

The studio keeps how it drew an icon in the file's `<metadata>`, so that it
opens again with every part still separate. It opens an icon from another tool
as one drawing on a ground, and leaves the file as it is until you change
something.

## Next steps

- [Iterate on a server](dev-loop.md)
- [Publish a module](publishing.md)
