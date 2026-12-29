# Designing a component's API

This document owns the shape of a component's public API: what becomes a part,
what stays a prop, what those things are called, and how a caller gets out when
the API does not cover them.

It deliberately does not repeat what other documents own. One link each:

- The six levels and what earns a place at each: [`README.md`](./README.md).
- `sv`, `<Box>`, `styles()`, themes, tokens, the 1920x1080 stage:
  [`packages/ui/README.md`](../../README.md).
- Stories and demos: [`@kromatv/workbench`](../../../workbench/README.md).
- Comments, naming, file size: [`CODE_STYLE.md`](../../../../CODE_STYLE.md).

The rules below are drawn from Radix, Base UI, Ark UI, shadcn/ui and React Aria,
and from the two facts that make this kit different from all of them. It is
authored against React Native, and it is driven by a D-pad as often as by a
pointer.

---

## 1. One vocabulary, and it is law

A component that is a set of parts exposes them as a namespace object:

```tsx
const Select = { Root, Trigger, Value, Item, Indicator };
export { Select };
```

Not `Object.assign(Select, { … })`. The bare name is never renderable, so there is
exactly one way to write every component and no ambiguity about whether `<Select>`
means anything. A face lives on the part that names it (§4), never on a callable
root.

The object is not tree-shakable, and that is accepted knowingly. Measured on the
repo's own Vite, a five-part namespace whose parts are 9.8 KB each emits 50,106
bytes when a caller touches one of them, against 9,825 for the same parts exported
individually. `/*#__PURE__*/`, `Object.freeze` and getters change nothing.
Exporting the parts beside the object recovers the bytes only for a caller who
stops writing `Select.Root`, which is the API. What it costs in this kit is small,
because a compound's parts are nearly always used together. The worst is
`InputGroup` at 4.0 KB gzipped, since its `Textarea`, `Button` and `IconButton`
parts are the only reason those atoms enter the graph, then `Field` at 0.7 KB, and
every other compound is under 300 bytes. Do not trade the vocabulary for that.

Part names come from this table. A name denotes a role, never a position, never an
input device, never a boolean spelled as a string.

| Part | Means | Notes |
| --- | --- | --- |
| `Root` | Owns state, semantics and context. | Required. Every compound has one. |
| `Trigger` | The control that opens or toggles the thing. | Required for anything that opens a surface. An `Attachment.Trigger` draws nothing: it makes the media and the name one control, and the actions beside it stay stops of their own. |
| `Panel` | The region a surface owns rather than pins: the body it scrolls, the region it expands, or the one it hands the whole stage to. | `Dialog`/`Drawer`/`Sidebar`'s scrolling middle between a pinned header and footer, `Resizable`'s re-proportioned area, `Disclosure`'s expanding region, the region one tab of `Tabs` or one step of `Stepper` shows, the player's stopped-state takeover, and a `CodeBlock`'s listing, which scrolls on both axes under its header. A `Menu.Panel` holds one component of the caller's own, drawn from the first opening on, so a long list of menus reads nothing at rest. Not `Backdrop`, which is the inert scrim and never holds a control. |
| `Popup` | The floating, styled, animated box. | Mounts itself into the overlay host. |
| `Backdrop` | The scrim over inert content. | Not `Overlay`, which reads as the popup. |
| `Item` | One entry of a collection: selectable, actionable, or simply listed. | Namespaced (`Menu.Item`), never prefixed. A document's bullet is an `Item` too: an entry does not have to be pressable to be one. A tab is an `Item` of its `List`: selecting it shows a panel already in the page, where a `Trigger` opens or toggles a surface. |
| `Choices` / `Choice` | The answers one question offers, and one of them. | `Questionnaire`'s. A `Choice` is the whole row and one focus stop: a radio, or a checkbox under its item's `multiple`, with the indicator a face. Not `Group` / `Item`: there the question is the `Item`, and its answers are not a collection of their own. |
| `Link` | An entry that goes somewhere: a crumb of a `Breadcrumb`, a destination of a `NavigationMenu`. | One focus stop, announced as a link. `asChild` makes it a real `<a href>`, and `onPress` is what a D-pad runs, since the spatial navigator drops the element. Not `Item`, which is an entry whether or not it goes anywhere: a `Breadcrumb.Item` holds a `Link` or a `Page`. |
| `Leading` / `Trailing` | The head and tail of a row: media, a face, a chevron. | Named for the end of the row, not for what is put there. Neither is a second focus stop, but for the controls a `ListRow.Line` holds at its tail. |
| `Indicator` | The selected/checked face. | Never pressable. See §2. |
| `Label` | The accessible name for the control. | |
| `GroupLabel` | A section heading inside the surface. | Never overload `Label` for this. |
| `Hint` | Help text about a CONTROL, wired to the description role. | The one spelling. `Description` and `HelperText` are banned as synonyms. |
| `Subtitle` | The second line of a HEADING. | Not a synonym for `Hint`: a hint describes a control to assistive tech, a subtitle is part of the title block. If it is not attached to a control, it is a subtitle. |
| `Detail` | The technical particular behind the hint: an error's cause, a code. | Distinct from `Hint`. `Hint` helps a user act; `Detail` is what they paste into a bug report. `Trace.Detail`, the diff stat or duration after a step's title, is the same role. |
| `Error` | Why a control or a step was refused, in words. | Drawn only while it is invalid, and announced as an alert. Not `Hint`, which helps before the fact, and not `Detail`, which is the cause a bug report wants. |
| `Actions` | The controls a surface offers: pinned to the end of a header or of a field's label row, or under an empty state. | Always plural, even when it holds one button. A `CodeBlock`'s, written outside a header, floats over the top end of its panel. A `Sidebar.Actions` follows a group's label or a row on its line, and its controls are the stops after it. It is a region, and `Action` beside `Actions` is a name one letter from another name. |
| `Input` / `Textarea` | The text entry a field owns. | Named for the entry, not the field. |
| `Value` | The thing being reported: a selection inside a trigger, a readout beside its `Label`. | Reports, never controls. `Select.Value` and `DataField.Value` are the same role. `Combobox.Value` gives the name it is written for the face the entry draws while it holds that name. |
| `Tag` | One of the names a field holds, drawn in its well with a way to take it out. | Its place comes from the value, never from where it is written: a written `Tag` only gives its name a face. Not `Chip`, which names a look, and not `Value`, which reports and never controls. |
| `Media` | The mark that stands for the thing: a glyph, a poster, an avatar, an illustration. | A leaf: `name` for a glyph the kit can size, children for media it cannot. shadcn's `EmptyMedia` is the same idea, a card's `Media` is the picture over its top, a dialog's heads the header with what the question is about, and a message's is its sender's avatar, at the foot of its side. |
| `Icon` | A glyph that is an affordance on a control. | A prop (`<Button icon>`), never a part. Where the mark is the subject rather than an affordance, it is `Media`. |
| `Group` / `Separator` | A section of items; a divider. | A separator is semantic, except between the crumbs of a `Breadcrumb`: there it is a face, because the list is what assistive tech reads. A menu's `Group` holds a choice when its items carry a `value`: radios, or checkboxes under `multiple`. |
| `Submenu` | A row that opens a list of its own, written inside it. | Not `Sub`. Under a pointer it opens beside the row; under a D-pad it replaces the list, with a way back. A `Sidebar.Submenu` opens its list in place below the row, under either input. |
| `Region` | The area a surface opens over at the point it was pressed, in place of a `Trigger`. | The context menu's. It is the one focus stop for what it wraps, so nothing inside it is pressable. Under `asChild` the one control in it is that stop, and keeps its own press. |
| `Menu` | One menu of a bar of them: its `Trigger` and its items. | `Menubar.Menu` only. It is a `Menu.Root` the bar holds open or closed. |
| `Slot` | One fixed position in a composite value: a character of a code. | Never pressable. Its place comes from its position in its `Group`, never from an index prop, because a hand-written index duplicates what the tree already says and a wrong one fails silently. |
| `Close` / `Title` | Dismisses; names the surface. | |
| `Clear` | Empties what a surface is about: the selection a `SelectionBar` counts. | Not `Close`: a closed surface keeps its state, a cleared selection is gone, and the surface leaves because nothing is left to show. |
| `SelectAll` | Widens a partial selection to the whole set it was drawn from. | Written while part of the set is selected, left out once all of it is. Not a checkbox: it widens, and `Clear` is the way back. |
| `List` | The container of items, where the Root needs a node of its own between it and them. | A virtualiser's scrolling node, or the tablist `Tabs` and `Stepper` arrow along. A `Menu.List` is what the component in a `Menu.Panel` returns: the items, where the Root cannot see them written. |
| `Empty` | What a collection shows in place of itself when it holds nothing. | A sibling of the `List`, never a child of it: exactly one of the two draws. Distinct from `<EmptyState>`, the molecule it is usually made of. |
| `Handle` | The grip on a boundary a reader may move: a seam between panels, or the top of a sheet that rests at more than one height. | The WHOLE strip is the control, so nothing inside it is pressable. `Drawer.Handle` steps its sheet to the next snap point on a press or OK, since a remote has nothing to drag. `Sidebar.Handle` opens or closes the sidebar under a pointer and is not drawn under a D-pad, which has the `Trigger`. Not `Resizer`, not `Splitter`, not `Divider`: a divider draws, a handle moves. |
| `Frame` | The stage a subject is arranged behind: the clipped box a crop is read from. | The WHOLE frame is the control: one focus stop that owns the drag, the pinch and the keys, so nothing inside it is pressable. Not `Viewport`, which is banned below, and not `Panel`, which holds content rather than a subject. |
| `Zoom` | Steps a view closer and further: a pair of controls. | Named for what it changes, never for the glyphs that draw it. Each end leaves the focus order when it has nowhere left to go. |
| `Rotate` | Turns the subject one fixed step. | `direction` says which way, as the viewer sees it. |
| `Reset` | Puts what a surface holds back to what it opened on. | Not `Clear`: a cleared selection is gone, a reset one is back at its default. Leaves the focus order while there is nothing to put back. `Questionnaire.Reset` puts the answers back to `defaultValue`. |
| `Addon` | A member of a group that nothing can press, shaped like the controls beside it: a protocol, a unit, a suffix. | Named for the role, not the content. `InputGroup.Addon` and `ButtonGroup.Addon` are the same thing. |
| `Previous` / `Next` | A step backwards or forwards through a sequence. | Named for the direction, never for the glyph that draws it. |
| `Skip` / `Submit` | Passes over a step on purpose; hands in what the steps gathered. | `Questionnaire`'s. `Skip` draws only on a step that is not required, which then counts as skipped rather than unanswered. `Submit` takes the place of `Next` on the last step, and goes back to the first required step left unanswered rather than hand in. |
| `Pages` / `Ellipsis` / `Status` | The run of page entries; the gap standing for the pages it skips; the "12 of 40" readout. | Pagination's three. `Status` reports, it does not control; `SelectionBar.Status`, the count a selection is at, is the same role. `Breadcrumb.Ellipsis` is the same gap in a path, standing for the levels it leaves out, and `AvatarGroup.Ellipsis` the disc counting the people it does not draw. So is `Questionnaire.Status`, the question a questionnaire is at. |
| `Page` | The crumb for the page being shown, where a `Breadcrumb`'s trail ends. | Announced as the current page and never pressable: a link to where the reader already is goes nowhere. Not `Pages`, Pagination's run of page controls. |
| `Resume` | The prompt saying a film opened where it was left, and offering the beginning. | The player's. It states what happened, so its words are a fact and never an offer, and it must not answer OK: a film that resumed would restart on a press of play. |
| `Elsewhere` | What the stage shows while the picture plays on another screen, such as an AirPlay one. | The player's. Drawn over the picture and under the chrome, and nothing in it is pressable, so every control stays where it was. The page's own subtitles give way to it. Not `Panel`, which takes the stage over and locks the chrome. |
| `Line` / `Area` / `Bar` | One series of a plot, drawn as the mark that names it. | Named for the MARK, never for what the data means. A series' paint and its scale are the Root's; a mark only says which field it draws. |
| `Line` (code) | One line of a `CodeBlock`'s listing, written where the line needs a `variant`: highlighted, added or removed. | Read by the `Panel` it is written in, which parses every line as one listing; it draws nothing anywhere else. A plot's `Line` above is the other one, and the two never meet in one compound. |
| `Line` (row) | A row of a list that is no control and holds its own: a setting beside its switch, an account beside its two buttons. | `ListRow`'s. It has the size and the words of the `Root`s around it, takes no press and is announced by nothing but what it holds. A row whose press is the whole row is a `Root`. |
| `Grid` | The ruled ground a plot is read against. | Furniture: it draws no value, and it is never a data mark. |
| `Axis` | One edge's scale: its levels and their labels. | `edge` says which one. Not `XAxis`/`YAxis`: a name denotes a role, and there is one axis part. |
| `Legend` | The key to a plot's colours. | Derived from the marks, so the key and the plot cannot disagree. Made of the `<Legend>` molecule, which is the same thing outside a chart. |
| `Tooltip` | The readout for whatever the cursor is on. | Positioned inside the plot rather than mounted into the overlay host, which is why it is not a `Popup`. Same role as the `<Tooltip>` molecule. |
| `Aside` | What stands beside a surface's main column where there is room for it, and is not drawn where there is not: the list of a flow's steps, a sidebar. | Its own focus group. A `Sidebar.Aside` opens as a sheet where there is no room. Not `Leading`, which is the head of a row and never a focus stop. `GuidedFlow.Status` is drawn in its place on a narrow screen. |
| `Header` / `Footer` | Layout regions of a surface. | Layout, not semantics. A chart's `Footer` is its caption, on the key's row. A table's `Header` is the same word for the same thing: the band that names its columns rather than filling them, and its `Footer` the band under its rows that sums them. A menu's `Header` names what it acts for, above its items, and the keys pass over it; in the sheet of a phone it takes the place of the title. A section's `Footer` is the note under its content, as a settings list says what a group is for under its card. |
| `Body` | What a surface is about, under its `Header`: the rows of a table, the matter of a card between its `Header` and its `Footer`. | Only where a `Header` exists for it to be distinguished from. Not `Content`, which is banned below, and not `Panel`, which is a region a surface scrolls or expands. |
| `Row` | One band across a table: a record, read left to right. | The rule between two rows belongs to the row UNDER it, so the last one cannot double the frame. |
| `Cell` | One field of a row, in the column its position gives it. | Its column comes from where it sits, never from an index prop: Yoga lines up the nth children of two rows, and nothing else does. |
| `Reactions` | The row a bubble drew, set over one of its edges: glyphs, a count, a control. | `Bubble`'s. A labelled row is one image read by its `label`; a row of controls takes none, and each control in it is a focus stop of its own. It keeps room for itself in the flow, so nothing under the bubble is covered. |
| `Jump` | The way back to the newest row of a transcript the reader scrolled away from. | `MessageScroller`'s. Drawn only while something newer is out of view, so it is never a focus stop with nowhere to go. Not `Next`, which steps through a sequence one entry at a time. |

Banned: `Content`, which meant a floating box in one library and an in-flow region
in another, and `Viewport`, which meant two different things in two libraries. Use
`Panel` or `Popup`, and `List`.

`Portal`, `Positioner` and `Anchor` are not parts here. React Native has no
portal, so a `Portal` part a caller must remember to write is a native bug waiting
to happen. `Popup` mounts itself. A positioner's transform is owned by the layout
engine and must not also be a caller's; keep it internal. An anchor is one node
with one position and no children, so it is a prop on the Root (`anchor={ref}`).

Adding a part means adding a row to this table in the same commit.

---

## 2. The Root owns; a part is a face

A caller must not be able to arrange the parts into something that lies to a
screen reader or steals a D-pad stop.

- **The Root draws the group role**, the parts carry their own. Nobody can compose
  a `radiogroup` that contains checkboxes.
- **The whole row is the control.** A television has one D-pad stop per row and a
  pointer deserves a hit area the size of the thing it is aiming at. So an
  indicator is a FACE (`<CheckboxFace>`, `<SwitchFace>`) with nothing pressable
  about it, and the row carries the semantics.
- **A container DECLARES to its parts; it cannot read them.** There is no
  `:first-child` here and Yoga has no `order`. A Root that needs to know its own
  contents walks its direct children once, sorts them, and publishes what it
  learned through context: a position (`first`/`middle`/`last`), a padding, the
  layout the shell takes. `<ButtonGroup>` and `<InputGroup>` are both this.
  Where a Root only places its parts, `sortParts` (`#ui/lib/parts/parts`) is that
  walk: `const [header, body] = sortParts(children, Header)` hands back the
  headers, then every other child.
- **What it publishes may be a face rather than a measurement.**
  `<Select.Root>` keys each item's `<Select.Media>` by that item's value, so
  `<Select.Value>` draws the pick's mark out of the context rather than out of a
  surface that is not open yet. A part whose face has to appear somewhere else is
  still a part; it is not an `avatar` prop.

The corollary is real API, and it must be documented on the component. A part must
be a direct child to be sorted, and only a part that reads the context takes part
in the shape. A fragment is no wrapper: the walk opens it (`directChildren`), so
a part written inside one is still direct. A part returned by a component of the
caller's own is not, because the Root cannot see what that component will draw.
A band of `<Dialog.Root>` or `<Drawer.Root>` written that way says so in
development (`SurfaceBand`, `PlacedBands`): it lands in the panel the Root
draws, or nowhere when the caller wrote the panel too, and the warning names
the band and its Root.

---

## 3. Composition by default; data by named exception

Composition is the default. Take a `data` array plus a render function only when
one of these six tests forces it, and say which test in the commit message, so the
exception does not spread by imitation.

| Test | When it forces data |
| --- | --- |
| **T1 Leaf** | The part has no addressable child and exactly one sensible position. `<Button icon>` beats `<Button.Icon>`. Ask whether a caller could want two, or one elsewhere. If no, it is a prop. |
| **T2 Virtualiser** | The collection can be long enough to need windowing. `FlatList`/`FlashList` require a `data` array; materialising N children to hand to a virtualiser defeats it. |
| **T3 Provenance** | The collection comes off the wire: a server-driven menu, a module manifest, a locale catalogue. Rendering data as children means writing a JSX interpreter over a parsed array. |
| **T4 Order-is-policy** | The arrangement must vary by locale, direction or platform. Dialog action order and RTL are policy; a caller cannot be asked to encode policy in JSX order, and there is no `order` to fix it afterwards. |
| **T5 Invalid arrangement** | Some arrangement a caller could write would break semantics or D-pad traversal. Then do not expose the parts that permit it. |
| **T6 Identity** | A data collection needs stable ids. If you cannot name one, you probably have a static collection and children are correct. |

T2 is the boundary that does not exist on the web, and it is the one that bites
hardest here. React Aria kept children syntax for collections and paid for it with
an entire fake-DOM implementation, a miniature `createElement`/`appendChild` that
the collection renders into before a second pass into the real tree. That cost is
the proof: children *and* data is not free. Do not pay it.

---

## 4. A face is written as its part

If a part exists for a face, that face has no prop. There is one spelling, and it
is the part:

```tsx
<ChoiceList.Item value="fr">
  <ChoiceList.Label>Francais</ChoiceList.Label>
  <ChoiceList.Hint>128 titres</ChoiceList.Hint>
</ChoiceList.Item>
```

This document used to say the opposite, that a `label`/`hint` shorthand was worth
keeping so the common row stayed one line. That is withdrawn, for three reasons the
kit paid for before the rule changed.

**Two spellings are two APIs.** Every reader learns both, every review allows both,
and they drift. The shorthand was the road nearly every call site took, so the
parts were the untested one: `<Callout>`'s `title` and `<Callout.Title>` were kept
in step by a test asserting the two render byte-identical HTML, which is the cost
of the second API written down.

**The shorthand hides the shape.** A caller who only ever writes `title=` never
learns the component is a set of parts, so the first time the design wants a badge
beside the title they ask for another prop. That is how `<PageHeader.Root>` arrived
at `title`, `suffix`, `icon`, `subtitle` and `actions`: five props forwarding to
three parts, two of them existing only to decorate one of the others. Written as
parts it is `<PageHeader.Title icon suffix>` and the question never comes up.

**A prop cannot be arranged.** The moment a row is a label AND a badge, or a title
with a chip after it, the shorthand is spent and the caller rewrites the whole call
site into parts anyway. Composition is what the component is for. The shorthand
only delays reaching it.

### The test that survives, inverted

The old rule's test was that deleting the sugar had to leave every behaviour
reachable through the parts. That test is now the migration's obligation. Deleting
a prop must leave nothing unreachable, and where it would, the answer is a new
part, never the prop back.

`<Drawer.Root>`'s header drew a close button; composing `<Drawer.Header>` silently
dropped it, and nine call sites had already hand-rolled their own and wired
`onClose` a second time. The fix was `<Drawer.Close>`, which reads `onClose` off
the shell context and renders nothing when the sheet cannot be dismissed. The
behaviour became reachable; it did not become a prop again.

Where the thing being deleted was also semantics, keep the semantics. A row's
accessible name comes from the plain text of its `<ListRow.Label>`. A row whose
middle column is a component that says its words through props has no text for the
row to read, so `<ListRow.Root label>` survives as a name that draws nothing.

### What is not a face

The rule is about faces. It does not strip the kit of props.

- **A leaf keeps its data props.** `<Button label>` and `<Chip label>` have no
  parts to write, and T1 in §3 is why.
- **Identity and behaviour stay props**: `value`, `id`, `disabled`, `selected`,
  `onPress`, and `icon`. §1's table says an icon is a prop and never a part.
- **The accessible name stays a prop on a Root**: `<ChoiceList.Root label>`,
  `<InputGroup.Root label>`, `<Dialog.Root title>`, `<Field.Root label>`. These
  name the thing to assistive tech, and the fact that a Root may ALSO draw a
  default header or label row from one does not make it a face a part exists for.
  The test is whether a part exists to write it instead: there is no `Dialog.Title`
  and no `Field.Label`, and none should be added.
- **A `data` collection is §3's question**, not this one.

### The escape-hatch ladder

1. A named part.
2. `render={(props, state) => ReactElement}`, the function form only, on leaf parts
   only. The caller spreads explicitly.
3. An exported context hook (`useChoiceItem()`, `useMenuItem()`). No prop merging
   at all, and unlike a cloned child it survives arbitrary wrapper depth.

### `asChild` is `<Slot>`, and its merge is defined

The kit has one slot primitive, [`lib/parts/slot.component.tsx`](../lib/parts/slot.component.tsx), and `asChild`
on a component means exactly `<Slot {...itsProps}>`. Radix leans on an implicit
merge. This kit cannot, because `style` is a positional array, press is a family
and a host ref is a component instance, so the merge is written down and it is
deliberately small:

- the child's own props win, prop by prop;
- `style` composes as `[slot, child]`, the child's declarations last, which is
  React Native's own precedence for an array;
- two handlers for the same event both run, the child's first;
- two refs both attach.

Anything subtler, meaning STATE-dependent coats, `sv` slots or focus scales, is not
a merge and stays on the component that owns it. `<Box asChild>` is the workhorse.
A wrapper whose only job is layout its child could carry hands that layout to the
child and renders nothing. It exists to DELETE elements; a component whose wrapper
paints, animates or carries semantics keeps its element.

### `asChild` on a control, and why it is the same rule

**`asChild` is how a control goes somewhere. It is the recommended pattern, and a
control that navigates uses it rather than a press handler.** A press that calls
the router is a link the browser cannot see: cmd-click and middle-click do
nothing, there is no address to copy, the status bar stays empty on hover, and
assistive tech is told "button" for a thing that is a link. `clients/web` holds a
gate that fails a build where a press handler navigates, including one that calls
a navigator a hook handed it.

A control takes `asChild` too, and it is Radix's spelling: the one element the
children resolve to becomes the control's host, so a route is a real `<a href>`
the browser can open in a tab, copy or middle-click.

It is also not a cost. Delegation deletes a pressable pair per control, so a
delegated grid touches FEWER fibers than the same grid without it, and under the
spatial navigator the host element is dropped before it is ever built, which is
why a television pays nothing for the pattern. The numbers are pinned in
[`audit/delegation.test.tsx`](../../audit/delegation.test.tsx).

```tsx
<Button label="More info" asChild>
  <RouteLink to="/movies/$id" params={{ id }} />
</Button>
```

The element is written as JSX at the call site rather than handed over as a
component, because a router's `to` is typed by the router's own generics and
those only instantiate where the JSX is written. Forward `to` through the control
instead and a dead route compiles without a word, since
`ComponentProps<typeof Link>` widens `to` back to `string`.

**The child's children are the control's `children`, and nothing else moves.**
That is the whole answer to the question a control raises and a wrapper does not:
a control composes its own inside. `label`, `icon` and the loading spinner are
props, so they keep composing around the child's children, and the delegate above
is self-closing because the button had nothing else to say. Written with content,
that content lands exactly where `<Button>{…}</Button>` would have put it. This is
Radix's `Slottable` without the marker element: the kit has one slot per control,
so there is nothing to disambiguate.

Where the content has to follow the interaction state, the render function
returns the element. It stays on the control, so its state argument keeps the
recipe's own slot types:

```tsx
<Focusable sv={sideNavRow} vars={{ current }} asChild>
  {({ slots }) => (
    <RouteLink to={to}>
      <Icon name={icon} color={slots.glyph.color} />
    </RouteLink>
  )}
</Focusable>
```

**One merge, not two.** A control delegates through the same rules as `<Box>`:
the child keeps what the router put on it, `style` composes with the child's
declarations last, both handlers run, both refs attach. The two sets barely
collide in practice, because a control contributes coats, a ref and a11y state
while a link contributes `href` and its own preload handlers. `style` lands
flattened on this path alone, because a router's link spreads the style it is
handed into its own active-state style and spreading an array yields
`{ 0: …, 1: … }`.

The one thing that does not merge is activation: the control wires no press here,
so a plain click is one navigation and a modified or middle click stays the
browser's. State-dependent coats still do not merge; the control resolves them
and hands the finished values over, exactly as before.

Delegation is a browser-target mechanism. Where there is no document, and under
the spatial navigator, the element is dropped and the pressable renders its
content instead, so a control that has to work on either passes `onPress` too. A
disabled control drops it as well: an `<a>` cannot be disabled.

A component that is both a layout and a control has ONE `asChild`, and it means
the control's: `<ListRow.Root asChild>` puts its parts inside the link rather than
around it, and the row's hover wash and semantics follow, because a delegated row
goes somewhere just as a pressable one does.

A coat is the one thing that composes through the slot rather than staying put,
and `<Frost>` is the case: it merges like any other style. `<Frost>` renders no
element, takes exactly one child, reads that child's corner, fill and edge off its
style or its `<Box>` shorthands, and coats it. That is why it has no `radius` prop
to keep in step with the surface's own.

Where the child is a render function there is no element to clone, and the slot has
nothing to merge into. `useFrostCoat(surfaceStyle, options)` is the form for that: it
hands back a coat, whose `style` the owning component states last on its surface and
whose `layerFor(slots.root)` it renders as the first child. A platform glass stands in
for the surface's fill, so it has to be told the fill the control wears NOW, hovered
or pressed; a surface that never repaints renders `layer` instead.
Prefer the component; reach for the function only when the ladder's step 2
has already taken the element away.

---

## 5. Controlled and uncontrolled

One signature, everywhere:

```
<thing>            controlled value
default<Thing>     uncontrolled initial value
on<Thing>Change    (next, details) => void
```

Giving the pairs `value`/`defaultValue`/`onValueChange`,
`open`/`defaultOpen`/`onOpenChange`, `checked`/`defaultChecked`/`onCheckedChange`,
`expanded`/`defaultExpanded`/`onExpandedChange`.

- **Never `onChange`.** In React DOM `value` + `onChange` means a form input with
  its own semantics, and reusing it invites `e.target.value`.
- **Controlled-ness is per prop and fixed at mount.** A control pins the mode on
  first render for exactly the reason React warns about an input flipping between
  the two.
- **Value first, details second.** `(next, details)` keeps the 95% call site as
  `onValueChange={setPicked}`; a details-only object costs every call site a
  destructure.
- **A dismissal carries its reason.** One `onOpenChange(open, details)` with
  `reason` beats four separate outside/escape/focus handlers, and this kit has a
  reason the web does not: `reason: 'back'`, the remote's Back button.

### One declaration per control

A component does not write that signature by hand. It declares its state once
with `defineControl` and runs it with `useControl` (`#ui/lib/control`):

```tsx
const counterControl = defineControl('counter', {
  state: { value: 0 },
  options: { step: 1, max: 10 },
  actions: {
    increment: ({ value, step, max }) => ({ value: Math.min(max, value + step) }),
    jump: (_now, to: number) => ({ value: to }),
  },
});

function Counter({ style, ...props }: Readonly<CounterProps>) {
  const [{ value, increment }, rest] = useControl(counterControl, props);
  return (
    <Button {...rest} onPress={increment} style={style}>
      {value}
    </Button>
  );
}
```

- **`state` is the three props of each key.** `value: 0` reads `value`,
  `defaultValue` and `onValueChange`, and starts from `0` when neither is given.
- **`options` are props the control reads and never changes**, each with its
  default. The component gets them resolved.
- **An action is a pure function.** It reads the state and the options as they
  are now and answers with the keys it changes. Arguments after the first are
  the action's own, and the component calls it without the first: `jump(4)`.
- **Every key has a setter**, `setValue(next, why?)`. A dismissal passes its
  reason there: `setOpen(false, 'back')`. A setter handed the details of another
  change keeps that change's reason, so a wrapper writes
  `<Inner onValueChange={setValue} />`.
- **`reasons` lists why a setter changes a key**, and types both ends.
  `reasons: ['trigger', 'escape', 'back']` lets the component give those and no
  other, and the app's `details.reason` is one of them, an action's name, or
  `set` for a setter given none, which is what a developer tool's call carries.
  `ReasonOf<typeof menuControl>` is that union, for the component's own
  `onOpenChange`. A control that lists none takes any reason, which is what
  lets it pass on another control's; `reasons: []` says its setters give none,
  and the union is then its actions and `set`.
- **`typed` widens a starting value** the compiler would read too narrowly:
  `state: { active: typed<number | null>(null) }`,
  `options: { steps: typed<readonly string[]>([]) }`.
- **Every change takes one path.** A value the control already holds is
  ignored. Otherwise `on<Key>Change(next, details)` runs, with the action's name
  as `details.reason` and who acted as `details.source`; `details.cancel()` keeps
  the value as it was. An action or a setter answers `false` when nothing
  changed.
- **`rest` is the props the control did not read**, for the component to pass on.
- **The props stay written in the component's interface.** The workbench reads a
  prop's type and its doc line where it is declared, and the compiler checks the
  three against the definition. `ControlProps<typeof counterControl>` is the same
  props derived, for code the workbench does not document.
- **A compound's Root publishes its control to its parts**:
  `partContext<ControlOf<typeof counterControl>>('Counter.Root')`.

A mounted control joins the engine of its `KitProvider`, which lists the
controls on screen and hears every change that took effect. A developer tool
reads them there and calls their setters and actions by name
([`docs/inspecting-a-screen.md`](../../../../docs/inspecting-a-screen.md)). It
tries an action on the state before anything is written, so an action reads its
arguments and nothing else: no ref, no clock, no module value.

---

## 6. Telling a caller what state a part is in

There is no CSS and no attribute selector on native, so `data-state` has no
equivalent. Three channels, in order:

1. **A block of the style.** `sv` paints `':hover'`/`':focus'`/`':press'`/`':disabled'`.
   The component computes the state; the recipe paints it. This covers almost
   everything and costs nothing. A control that is no variant of anything states
   the same blocks in its `styles()` entry: `<Focusable style={s.card}>` paints
   what `s.card` says about each state. A part inside the control, however deep,
   says what it changes with it in a `'group:hover'` block of its own entry:
   `title: { color: 'text', 'group:hover': { color: 'accent' } }`. No prop is
   handed down, and only the parts that name a `group:` state draw again.
2. **Render-prop-with-state**, for a caller who must render *differently* rather
   than paint differently: `children` as a function of a state object.
3. **An exported context hook**, for a subtree several levels below the part, where
   a render prop at every level is unbearable.

Use one state vocabulary across all three, matching the recipe: `hover`, `focus`,
`press`, `disabled`. Extend the render-prop state object with
the semantic states the recipe treats as variants: `selected`, `open`, `checked`,
`expanded`, `invalid`, `first`, `last`.

The distinction that decides which is which is that interaction state is a state
and semantic state is a variant. A toggle's pressed-in reading is owned by the
component's props, not by the pointer.

On react-native-web targets, also emit `dataSet` for the same states. It costs a
prop and it gives the web shells stable selectors without test ids.

---

## 7. Prop naming

| Use | Not |
| --- | --- |
| `label` | `title`, `text`, `name` (for the accessible name) |
| `hint` | `description`, `helperText` (`subtitle` is a different role, see §1) |
| `icon` | `glyph`, `iconName` |
| `tone` | `color`, `intent`, `status`, `severity` |
| `size` | `scale`, `density` |
| `thickness` | `stroke`, `weight` (for the width of a drawn line) |
| `disabled` | `isDisabled`, `enabled` |
| `multiple` | `type="multiple"`, `mode="multi"` |
| `onValueChange` | `onChange`, `onSelect`, `onUpdate` |

Four laws behind the table:

1. **No boolean spelled as a string.** `multiple`, not `type="single"`.
2. **No `is` prefix** on a prop. It reads as a question, not a state.
3. **The same role gets the same name in every component**, or the vocabulary is
   worthless.
4. **No abbreviations.** `Submenu`, not `Sub`.

Law 3 is the one this kit has broken worst, and `size` is where. It has meant a
control size, two different distance scales, a px diameter and a px thickness.
Everything but the first two is now spelled for what it measures.

`thickness` is the width of anything the kit draws: the rule of a `<Divider>`, the
track of a `<Progress>`, the outline of an `<Icon>`, the arc of a `<ProgressRing>`.
`stroke` is not a prop name here. It survives only as the SVG attribute a renderer
writes, where on native it means the paint rather than the width, which is exactly
why it is the wrong word for a caller.

`diameter` is a px box on a control that also wears a shell, which is why
`<IconButton>` takes one. That component reads a `sm | md | tv` step off its group,
so `size` on it would have to mean the step and the box at once, and one word
cannot do both.

What `size` still means is the settled pair, and there are exactly two:

- On a control that wears a shell, `size` is the step in
  [`lib/field/field-shell`](../lib/field/field-shell.ts) (`sm | md | tv`).
- On a round leaf (`<Spinner>`, `<Avatar>`, `<StatusDot>`, `<Icon>`, `<Logo>`,
  `<ProgressRing>`), `size` is the diameter in px, because that is the only
  measurement it has.

A distance is never `size`. It takes a name for what it measures. A component that
genuinely has its own ladder names its own type, but keeps the same three words.

A prop that is only ever set one way is deleted, not defaulted. A handler whose
only job is to redirect focus takes the target, not the event.

A side is a start or an end, never a left or a right: `ps`, `me`, `start`,
`end`, `paddingStart`, `borderEndWidth`, `textAlign="start"`, and a prop that
names an edge takes `start` or `end` (`<Drawer.Root side="start">`). The start
is on the right in a language written right to left, and the layout mirrors
with nothing written for it. What reads the same in every script (a seek bar,
transport controls, a chart, a picture, a code listing) sits in a
`<Box dir="ltr">`, which keeps that direction in every language; its sides are
still written start and end. A value a render computes rather than lays out,
such as the sign of a slide or the step of an arrow key, reads
`useDirection()`. `<Icon>` turns a glyph that points a way (a chevron, an
arrow, back, forward, an external link) round by itself, and never a media
glyph. `kroma/no-physical-side` refuses the physical names.

---

## 8. Adding, promoting, renaming

**Adding.** The trigger is whether this arrangement has now been written twice. If
so, it earns a level. Which level is [`README.md`](./README.md)'s question, not
this document's.

**Promoting from an app.** A component moves out of `clients/*/src` or
`packages/tv/src` and into the kit when it is a reusable arrangement rather than a
product decision. Move the folder, bring its story and its demos with it, and
delete the original. A promoted component that leaves a copy behind has made things
worse. If it names a route, a server call or a session, it is a page and it stays
where it is.

**Renaming.** Rename in one commit across the whole tree; there are no deprecation
shims. Every call site is in this repo, `bun run typecheck` is the gate, and a shim
that outlives the migration is a second API nobody is maintaining.

**Its name.** Nobody writes a `displayName`. The build (`kroma-names` in
`kromaUI()`, and the same door walk in the Metro transformer) follows the kit's
two doors, `@kromatv/ui` and `@kromatv/ui/kit`, to the file that declares each
export: a PascalCase component is named as the door exports it, and each part of
an exported namespace `Namespace.Key`. That is what React DevTools and
`componentName()` (`#ui/lib/parts/component-names`) read in a minified build, and
only what a door exports is named. `kit-names.compiled.test.tsx` holds every
door export to it.

---

## 9. The checklist

Before a component is done:

- [ ] Parts are a namespace object; the bare name renders nothing.
- [ ] Every part name is in §1's table, or the table grew in this commit.
- [ ] The Root owns state, semantics and behaviour; no indicator is pressable.
- [ ] A `data` prop, if any, names which of the six tests forced it.
- [ ] No prop writes a face a part exists for. Every `label`, `hint`, `title`,
      `subtitle`, `detail`, `actions` or `footer` on a compound is either a part
      or a name nothing draws.
- [ ] Nothing is reachable only through a prop. Where a part could not express
      something, the part grew; the prop did not come back.
- [ ] `value`/`defaultValue`/`onValueChange`; no `onChange`.
- [ ] The shape comes from `lib/field/field-shell`, not from the component's own
      paddings.
- [ ] Every side is a start or an end; what stays physical sits in a
      `dir="ltr"` box.
- [ ] It has a story, and the story passes `variants` so the controls derive.
- [ ] It works under a D-pad and under a pointer without the caller writing
      anything different.
