# @kromatv/icon-studio

Draws a module's icon. [Draw the module's icon](../../docs/modules/icon.md) is
the guide for the people who use it.

| Folder | What it holds |
| --- | --- |
| `src/design/` | an icon as data (`IconDesign`), the SVG it draws and the way back from an SVG. Plain functions, with no DOM |
| `src/library/` | the icons that can stand on it: Tabler from the installed package, every other set from Iconify |
| `src/page/` | the editor, made with `@kromatv/ui` |
| `src/wire.ts` | what the page and the `kroma` CLI say to each other |

The CLI (`packages/cli/src/icon`) links the first two folders and serves the
page. In this repository it serves the page's source through Vite. The published
SDK carries it built, in `studio/`.

```bash
bun run kroma icon modules/tv.acme.notes           # the studio, on a module
bun run --filter '@kromatv/icon-studio' build      # the page as the SDK ships it
bun run --filter '@kromatv/icon-studio' letters    # the outlines of the letters, from the kit's font
```

An icon carries its design as JSON in its own `<metadata>`. A change to
`IconDesign` must still read the designs that icons already carry.
