# The component hierarchy

Six levels, built bottom-up. Each one is only allowed to know about the levels
below it, which is the whole reason the split earns its keep. You can read a level
without reading the app.

| Level | Where | What earns a place |
| --- | --- | --- |
| 1. Tokens | [`src/core/tokens/`](../core/tokens) | A raw value that cannot be decomposed: `#F4B642`, `16`, `Hanken Grotesk`. |
| 2. Atoms | [`atoms/`](./atoms) | One indivisible control. Break it down and it stops being useful. |
| 3. Molecules | [`molecules/`](./molecules) | A few atoms bonded into one arrangement the design names. |
| 4. Organisms | [`organisms/`](./organisms) | A whole region of a screen, usually owning behaviour. |
| 5. Templates | [`templates/`](./templates) | A page skeleton: where things go, with no data. |
| 6. Pages | not here | A template filled with real data. See below. |

Beside the ladder, and not a rung on it, sits [`common/`](./common): helpers the
kit exports that draw nothing. `<If>` is the one that exists. The levels above are
a DESIGN hierarchy, and control flow has no place in one, so a thing that renders
no pixels goes here rather than being filed as an atom it is not. A component in
`common/` may be used from any level, which is exactly why it has to earn the name
by being visual-free: it has no design meaning to invert.

## Pages are not in the kit

A page knows the server, the router and the session, so it belongs to an app
rather than to a design system: `packages/tv/src/features/*` for the 10-foot
screens, `clients/*/src` for the browser and phone ones. A kit that shipped pages
would be shipping the product, and every screen would have to be re-approved by
the design system to change a string.

## Composed, not configured

The kit's components follow Radix's shape. A component that is a *set of parts*
exposes them by name and lets the caller arrange them, rather than growing a prop
for every arrangement anyone might want.

```tsx
// Configured: every new demand is another prop, and the component becomes a
// switchboard nobody can read.
<ChoiceList items={items} renderBadge={...} hintPosition="below" showIcons />

// Composed: the caller writes the row, the component owns the behaviour.
<ChoiceList.Root label="Bibliotheques" value={picked} onValueChange={setPicked}>
  <ChoiceList.Item value={lib.value}>
    <ChoiceList.Label>{lib.label}</ChoiceList.Label>
    <ChoiceList.Hint>128 titres</ChoiceList.Hint>
  </ChoiceList.Item>
</ChoiceList.Root>
```

That is the whole of it here. [`SCREENS.md`](./SCREENS.md) says how the pieces go
together on a screen. [`DESIGN.md`](./DESIGN.md) owns the rest: the part
vocabulary and what each name means, the six tests that decide when a `data` prop
beats children, the controlled/uncontrolled signature, why a face a part exists
for is never also a prop, the escape-hatch ladder, what `asChild` means here and
the merge it is defined as, prop naming, and the checklist a component passes
before it is done.

Read it before adding a component or changing one's props.

## A component is a folder

```
atoms/button/
  button.component.tsx              the component and its props
  button-variants.ts                its variants, declared once
  button.story.mdx                  its documentation, and what the workbench shows
  button.fixtures.tsx               helpers the document imports, where it needs any
  button.detail-actions.demo.tsx    a worked example; the file IS the code sample
  index.ts                          re-export, so importers write './button'
```

Everything about one component sits together. Change it and its story and its
examples are in the same folder, so there is nowhere for them to rot unnoticed.
The `index.ts` is what lets the level barrel keep saying `from './button'`.

## Getting them out

Three doors, in the order you should reach for them:

```tsx
import { Button, ListRow, Rail } from '@kromatv/ui/kit';        // 1. the flat barrel
import { Button } from '@kromatv/ui/kit/atoms/button';          // 2. one component
import { colors } from '#ui/core/tokens';                      // 3. inside the kit only
```

1. `@kromatv/ui/kit` re-exports all four component levels flat. App code should use
   this and never learn which level something is at. The levels are for the people
   editing the kit.
2. `@kromatv/ui/kit/<level>/<name>` is one component, for a package that wants
   `Button` and nothing else. It is a single wildcard in `package.json`, so no list
   is maintained: add a folder and it is importable.
3. `#ui/*` is the kit's own internal alias (package.json `imports`) so its files
   never climb `../../..`. It is NOT for consumers. Four resolvers have to be told
   about it separately, because none of them reads the others' config:
   `tsconfig.base.json`, `vitest.config.ts`, `packages/bundler/src/rnw.ts` (every
   web target) and `clients/expo-build/metro-workspace.ts` (Metro).

Doors 1 and 2 cost the same, which is why door 1 can be the default. Measured with
the repo's own Vite, `import { Button } from '@kromatv/ui/kit'` and
`import { Button } from '@kromatv/ui/kit/atoms/button'` emit the same 478,646 bytes
before gzip. `Text` and `ListRow` agree to the byte too, and gzip differs between
them by 0.3%, which is chunk ordering. What buys that is `"sideEffects": false` in
[`package.json`](../../package.json), the one thing that lets a bundler drop a
barrel's untouched re-exports. Delete it and door 1 keeps the whole kit: a single
`<Text>` off the flat barrel goes from 33 KB gzipped to 166 KB, and `<Button>`
from 120 KB to 191 KB. Nothing in this package runs at import time, so the field is
true. Do not "tidy" it away.

## Moving a component between levels

Move the folder and fix the two barrels. That is all. The workbench follows on its
own, because it reads the level from the file's path rather than from a field
anything could get wrong. See `tierFor` in `@kromatv/workbench`.
