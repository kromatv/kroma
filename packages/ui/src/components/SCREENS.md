# How a screen is laid out

[`README.md`](README.md) says which level a component belongs to and
[`DESIGN.md`](DESIGN.md) how its API is shaped. This file says how the pieces go
together on a screen: what gets a card, which button goes where, how a form is
stacked, and what happens to a long text. It applies to every screen, on a phone
first. Where Apple, Google and WCAG agree, the rule is theirs; where they differ,
the choice is written down here. Their pages are listed in
the `interface-design` skill.

A screen that breaks a rule is fixed in the kit when the kit draws the part, so
every other screen gets the fix too.

## One screen, one question

- One primary button on a screen, a sheet or a dialog. It is the thing most people
  came to do. A screen of settings that apply as they are changed has none.
- The title says where the reader is. One sentence under it, two lines at most on a
  phone, or nothing.
- A page's own actions ("Add a library", "Invite") are `<PageHeader.Action>`s beside
  the title: a glyph on a phone, a button with its label from 600 px up. In the phone
  app, where the bar holds the title, they stand in the bar. The order is secondary,
  primary, overflow menu. None is a gold slab over the content.
- A state beside the title ("Live", "On") is a short tag, never a sentence.
- A list's own bar (search, filters, sort) stays on one line on a phone: a short
  placeholder, and the filters behind one button.

## The bar at the top

- On a phone it is the system's own bar, never one the page draws. The page gives it a
  title and, when it has one, an action.
- The title stands in it from the start, on the line of the way back. An arrow alone
  over a large title spends two lines on one, and Apple keeps large titles for the
  first page of a tab.
- Only a page about one thing keeps its name in the page, because the name can be long:
  a film, a request. The bar shows it once the page's has scrolled away.
- The page's actions stand at the end of it, across from the way back: the overflow
  menu, then the one thing the page is for. They are the system's own buttons on an
  iPhone, none of them filled: gold stays with the form's Save. Two at most, the rest in
  the menu, so that the title keeps its room. `<PageHeader.Action>` goes there by itself.
- What acts on a list (search, filters, sort, pause) stays with the list, not in the bar.
- What scrolls under it blurs and fades out a little below the title, with no line where
  it ends. The stack draws that over every page (`UnderBar`, with the kit's `FrostFade`),
  and the app draws the title (`BarTitle`): behind a title of its own, iOS stands a flat
  band that ends on a line, which no setting takes away. A page gives the bar its title
  with `barOptions` and its scroller `useUnderBar()`, and draws nothing behind the bar.
- A page with little on it does not scroll: where its content fills the page, it takes
  its height from `useFilledPage()`, which leaves out what the bar covers.
- It stays while the page scrolls. The first page of a tab has no bar: the tab's name,
  or the mark on Home, stays in place instead.
- The way back is the system's button. On an iPhone it opens the pages behind it on a
  long press, each under its title, so every page has one, even a page that draws
  nothing in the bar.
- The title is short, 15 letters or so, and is the words that opened the page.

## Everything can be left

- Whatever opens shows how to leave it, in the same place each time. Escape and a press
  outside are shortcuts nobody can see.

| What opened | What closes it |
| --- | --- |
| A page | the back arrow of the bar, or the menu it stands in |
| A question or a form in a dialog | Cancel, beside the action |
| Any other dialog or drawer | the X in its corner |
| A sheet of the phone | a finger that slides it down by its grabber, a press outside, or Back on Android |
| A page reached by a link, signed out | a link to the sign-in page |
| Anything on a television | Back on the remote, and no button |

- Kit surfaces draw that X by themselves when nothing in them closes them.
- A sheet that slides under a finger has no X: the system's own have none, and the grabber
  says it. Its `SheetTitle` gives a screen reader Close as an action, and draws the X where
  the same sheet cannot slide: as a dialog on a wide window, and in the player's panel.
- Cancel says that nothing is kept, so it goes where something would be lost. An X is
  for what is only looked at or picked from. Never both.
- A dialog that cannot be closed for now, as it saves, takes no `onClose` and shows no X.
  A wait that may never end becomes closable.
- A small menu beside the button that opened it needs none: that button closes it.

## One edge

The title, the sentence under it, section titles, notes, fields and cards all start on
the page's one edge. What is inside a card starts on the card's.

## Cards

| What it is | What it wears |
|---|---|
| Settings, people, sessions, files: things of one kind | One `<ListRow.Group>`, a row each |
| One subject with its own facts and actions | One `<Surface>` |
| A few fields that go together | No card: `<Field.Root>`s under a section title |
| Something already inside a card | No card: rows and hairlines |

- **Never a card inside a card.** A sheet and a dialog are a ground, not a card: a
  list inside one is a `<ListRow.Group>`, and what is in that list is a row.
- A desktop draws the same single list as a phone, wider. It does not go back to a card
  per item.
- Cards of one row are the same height.
- **What is in a card is as far from its curve as from its straight side.** So the room
  at the side is at least the card's corner radius: with 17 px beside a 28 px corner, the
  first word of a table stood 9 px from the curve, and looked pushed into it. A hairline
  starts under that first word. Take the radius from the theme, never a number: the
  phone's corners are rounder than the browser's.
- A card is not a way to add space. A section title and 28 px do that.

## Rows

Every row of every list has one size on a device, and the kit holds it:

| | One line | With a hint | Label | Hint |
|---|---|---|---|---|
| Phone, tablet, any window under 600 px | 58 px | 72 px | 16 px | 14 px |
| Computer | 52 px | 60 px | 15 px | 13 px |
| Television | 68 px | 96 px | 26 px | 23 px |

- **A row says no `size`.** It takes the app's, so a new list looks like the others
  without a word about it.
- These are the least a row measures, never a fixed height: a long name in German, two
  lines of hint or the reader's larger text make it taller.
- A row of words alone is as tall as the one with an icon beside it. The icon is a 34 px
  well, and a face or a logo at the head of a row is 34 px too.
- A row that is pressed is a `<ListRow.Root>`. One that holds a switch, a menu or two
  buttons is a `<ListRow.Line>`, and a setting is a `<SettingLine>`, which is one.
- A list long enough to recycle its rows has to know their height first:
  `useListRowHeight()` gives it, and follows the reader's text size.
- A menu that opens over a button keeps its own tighter rows: it is not a list on a page.
  In the dialog or the sheet a phone opens it in, its rows are as tall as a list's.

## Lists on a phone

- A table becomes a `<ListRow.Group>`: the name and two or three facts on the row, the
  rest in the sheet it opens.
- An entry that has a form (a provider, a folder) is a row, and its form is a dialog.
- A block with filters shows one button, whose words are the filter that matters most
  ("Last 7 days"). The rest is in the sheet it opens.
- An empty block is one line in the block's own list. An empty page is an
  `<EmptyState>` with no card around it, and it does not repeat the header's button
  that adds.
- In the phone app, three empty pages have a live Kromie in place of the icon, through
  the `art` of `<EmptyPage>`: "My list", the downloads and the notifications. It is drawn
  in 3D and costs battery, so another page gets one only when it is a whole page, seen
  rarely, with nothing else on it. A filter that finds nothing keeps its icon.

## When something fails

- A page that failed says three things: what happened, why in a sentence, and the way
  on. It is an `<EmptyState>` with `layout="fill"`, and the phone app's `<TroublePage>`
  draws it for every screen, the player included.
- The way on is its one primary button: the downloads with no server, the home page
  from a room that ended. "Try again" comes second, or is the primary where it is the
  only thing to do. The way back is the bar's, and is never repeated as a button.
- Each cause has its own icon. A Kromie stands in for it in two cases only: the server is
  out of reach, or something went wrong that has no name. It is a treat, not a habit.
- The raw cause goes under the sentence, in the detail, where it can be copied.

## Section titles

`<Section>` draws them: the overline, 12 px over the content, with no rule under it.
One action at most, at its end, `sm`. A second one goes in a menu. The note that
explains a group goes under it, once.

## Buttons

| Variant | For | On a screen |
|---|---|---|
| `primary` | The one action the screen is for | One |
| `glass` | Every other action | Any |
| `ghost` | The way out: Cancel, Skip | Beside a primary or a glass |
| `dangerGhost` | Opens a confirmation that destroys something | Its own line |
| `danger` | Destroys it, inside that confirmation | One |
| `scrim` | Over artwork | On a picture only |

- **Two sizes.** `md` (50 px) ends a form, a sheet or a dialog. `sm` (40 px, 44 px to
  the touch) sits in a row, a card or a section title. `lg` is for a hero.
- Buttons on one line are the same size. The variant says which one matters, never
  the size.
- **Two buttons on a line at most, and a line never wraps.** The third goes in a menu.
- `<ActionRow>` holds the buttons that end a form, a sheet or a dialog. On a phone
  they share its whole width, Cancel first. From 600 px up they take their own width
  and stand at the end.
- A label starts with a verb and says what happens: "Save", "Add a folder", not
  "OK". It is never cut.
- A disabled button is a button that will work once something is filled in. A state
  ("Selected") is a tag or a tick.
- While it works, a button shows its spinner in place and keeps its width.

## Destroying something

It never shares a line with Save. `<DeleteLine>` is the last thing in the body, on its
own line, and it asks first in a dialog that names what goes.

On a page of settings it is a row like the others: `<ListRow.Root tone="danger">`, alone
in the last group of the page, with a hint that says what goes.

## Forms

- One column. Label over the field, always there: a placeholder is an example, not a
  label.
- Every field the same width as the others of its group. 16 px between two fields,
  28 px between two groups.
- The right keyboard and the right autofill for each field.
- Pick rather than type: a switch for yes or no, a `<Select>` for one of many, tags
  only for several of a few.
- An error sits under its field, says what to do, and shows once the reader leaves
  the field. Save waits for a change, then stays pressable when the reason it would
  fail is not on screen.
- **A setting applies when it is changed. A form is saved.** One screen is one or the
  other, never both.
- A form that is saved shows its buttons where the thumb is: at the foot of the
  sheet or the dialog, fixed, with only the body scrolling. A page that is saved ends
  with a `<SaveBar>`.

## A setting is one row

- The label leads and wraps onto two lines. The control trails.
- **Every control ends on the same edge**: a switch, a value with its chevron, a
  stepper.
- Rows breathe the same, whatever the control is made of.
- The hint is one sentence, 90 characters or so, and it is shown whole. What needs a
  paragraph goes in the group's note or in the setup guide.
- A value too long for its half of the row goes under the label.
- The glyph at the end says what a press does: a chevron opens a page, a pair of
  arrows opens a choice. A row that acts in place has none.

## Text

- A label, a button, an error, a hint and a price are never cut. They wrap.
- A name that comes from someone's files (a title, a path, a host) may be cut, on
  one line, and the whole of it is one press away.
- 16 px for what is read, 13 px for what comes with it, 11 px for an overline and
  nothing smaller.
- On a television, on its 1920 px canvas: 29 px for what is read, 26 px for a control,
  24 px for what comes with it, and nothing under 23 px, the smallest size Apple allows
  on tvOS. Only the `Tv` roles are used there.
- On a television, a text that can outgrow its place is a `focusable` `<ScrollArea>`:
  the remote enters it and scrolls it, and its thin bar says that there is more. The
  bar lights up under the remote: a text never wears the focus ring.
- On a television, a text a page holds to a few lines and cuts opens whole on a page of
  its own: `<ClampedText>` says when it is cut, OK opens it, and a soft ground marks it.
- A type role leaves 1.23 of its size to a line, so an accent on a capital is whole: an
  iPhone cuts what is over the line's box.
- A screen still works with the text at twice its size and at 320 px wide.

## Reach

- 44 px at least for anything that is pressed, 8 px between two of them. Apple asks
  for 44 and Google for 48: rows and `md` buttons are over both, and a small button
  reaches 44 through its touch margin.
- What is pressed without looking, Play or Save, is at the foot of a phone.
- Anything a swipe or a long press does, a button does too. A row of a long list may
  keep its lesser actions off the screen: then the swipe, the long press and a screen
  reader's own menu each offer all of them. `<Menu.Region asChild>` around the row
  gives the last two.
- A menu opened by a long press says what was held: `<Menu.Header>` repeats its picture and
  its name. The action that cannot be taken back comes last, after a `<Menu.Separator>`.
  It may also lead to a page that is reached another way: a download's, or its show's.

## Everyone

- Text on its ground: 4.5 to 1, 3 to 1 from 24 px or 19 px bold. A control's edge and
  a glyph that means something: 3 to 1.
- Colour never says it alone: a red state also has a word or a glyph.
- Every control has a name a screen reader says, and the name starts with the words
  on screen.
- What changes without a press (saved, failed, three results) is announced.
- The focus ring is never hidden, by a bar or by a card's edge.
- One accent frame at a time. What is chosen has an accent edge, and the edge gives way
  to the focus ring: `<ChosenFrame>` on a tile, `chosen` on a `<ListRow.Root>`, and
  `':focus': { borderColor: 'transparent' }` in a recipe. A check or a tint says it is
  chosen while the ring is there.
- On a television, a press sinks the control a few pixels and changes no colour: the
  focus has already lit it, and a darker fill reads as a control that went out.
- Motion follows the reader's setting.

## Widths

| Name | From | What changes |
|---|---|---|
| `base` | 0 | One column, buttons across, sheets from the foot |
| `md` | 600 | Dialogs in the middle, buttons at their own width |
| `lg` | 1024 | A menu beside the page, two columns where they help |
| `tv` | 1920 | The ten foot sizes |

A number written for one width is a bug at the others. Give a size, a gap or a
column count per width, and look at the screen at 320, 390, 820 and 1280.
