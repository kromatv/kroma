# What the platforms ask for

Each line is a rule and the page it comes from, read on 2026-12-24. Follow the link
before you argue from one: the pages change. Apple's pages are drawn by script; the
same text is at
`https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<page>.json`.

## Where they differ

| | Apple | Google | WCAG 2.2 AA |
|---|---|---|---|
| What a finger can press | 44 × 44 pt ([buttons][a-buttons]) | 48 × 48 dp ([touch targets][g-a11y]) | 24 × 24 px, or room around it ([2.5.8][w]) |
| Room around it | about 12 pt with an edge, 24 pt without ([accessibility][a-a11y]) | | |
| Body text | 17 pt, never under 11 ([accessibility][a-a11y]) | | |
| Text enlarged | to 200 % at least ([accessibility][a-a11y]) | | to 200 % ([1.4.4][w]) |
| Contrast of text | 4.5:1, 3:1 from 18 pt or bold ([accessibility][a-a11y]) | 4.5:1, 3:1 from 18 sp, or 14 sp bold ([contrast][g-a11y]) | 4.5:1, 3:1 for large text ([1.4.3][w]) |
| Save and Cancel of a sheet | in its bar, Cancel first, Done last ([sheets][a-sheets]) | at the end of the dialog, the confirm last ([dialogs][g-dialogs]) | |
| The main action of a screen | in the bar, at its end ([toolbars][a-bars]) | a floating button or a filled one ([buttons][g-buttons]) | |
| The way back | the bar's standard button, with no words ([toolbars][a-bars]); a long press lists the pages behind it ([iOS 14 back buttons][a-back]) | an arrow at the start of the bar ([app bars][g-bars]) and the system's gesture; nothing written on a long press | |
| The bar while the page scrolls | always there, clear at rest ([toolbars][a-bars]) | there, or tucked away until the page scrolls back ([app bars][g-bars]) | what it covers is never the focused control ([2.4.11][w]) |

A product that ships on both picks one and writes it in its own docs. The larger of
the two is the safe one for a size.

## Buttons

- One or two prominent buttons in a view, no more. [Apple][a-buttons]
- "Use style, not size, to visually distinguish the preferred choice": buttons side
  by side are the same size. [Apple][a-buttons]
- The label starts with a verb and says what happens. [Apple][a-buttons]
- A button that destroys never wears the primary style. [Apple][a-buttons]
- A button that works shows it in place, with a spinner and a label that changes.
  [Apple][a-buttons]
- One filled button to a page, tonal or outlined for the rest, text for what matters
  least. [Google][g-buttons]
- A button is never narrower than its label. [Google][g-buttons]

## Cards and lists

- Boxes inside a box "can make your interface feel busy and constrained": use padding
  and alignment instead. [Apple][a-boxes]
- A card holds one subject. Do not force content into cards where a title and some
  room would do. [Google][g-cards]
- Settings are grouped, not one card each. [Google][g-settings]
- What is in a card keeps clear of its rounded corners: Android's card adds 30 % of the
  radius on each side so that nothing is cut ([Google][g-card-view]), and iOS gives the
  room each corner takes so that a title can be moved out of it
  ([Apple][a-corner-insets]). That is a floor against a cut, not enough for the eye.
- A row's text is short enough not to be cut. [Apple][a-lists]
- A chevron means the row opens something. [Apple][a-lists]
- A switch belongs in a row, whose text says what it changes. [Apple][a-toggles]

## Forms

- A field keeps a label of its own: a placeholder goes away with the first letter.
  [Apple][a-fields]
- Fields are stacked, evenly spaced, and as wide as each other. [Apple][a-fields]
- The keyboard matches what is typed. [Apple][a-fields]
- Offer a choice before asking to type. [Apple][a-data]
- Check a field when the reader leaves it, and say so beside it. [Apple][a-data]
- What is required and what is wrong are said in words, with how to put it right.
  [3.3.1, 3.3.2, 3.3.3][w]
- Do not ask twice for what was already given. [3.3.7][w]
- Signing in works with a password manager and with paste. [3.3.8][w]
- Something that cannot be undone can be checked or confirmed first. [3.3.4][w]

## Settings

- Offer few, with good defaults: most people never open them. [Apple][a-settings]
- The label may wrap. The line under it says the value, or one short sentence.
  [Google][g-settings]
- From fifteen on, split them into screens. [Google][g-settings]
- No generic label: "Set", "Edit", "Manage", "Choose". [Google][g-settings]

## Dialogs

- An alert is for what cannot be undone or cannot wait, and holds a title, a sentence
  and three buttons at most. [Apple][a-alerts]
- One sheet at a time. [Apple][a-sheets]
- Focus moves into a dialog, stays there, and goes back where it was.
  [2.4.3, 2.1.2][w]

## Everyone

- Colour is never the only sign. [Apple][a-a11y], [1.4.1][w]
- What a gesture does, a button does too. [Apple][a-a11y], [2.5.1, 2.5.7][w]
- The edge of a control and a glyph that means something: 3:1. [1.4.11][w]
- A screen works at 320 px wide without scrolling sideways. [1.4.10][w]
- Focus is seen, and nothing covers it. [2.4.7, 2.4.11][w]
- The name a screen reader says holds the words on screen. [2.5.3][w]
- What changes on its own is announced. [4.1.3][w]
- The same thing has the same name and the same place on every screen.
  [3.2.3, 3.2.4][w]
- Motion is optional: nothing is said by motion alone. [Apple][a-motion]

## Televisions

- Text is 29 pt by default, never under 23. [Apple][a-a11y]
- What can be focused is 66 × 66 pt, 56 at least. [Apple][a-a11y]
- What has the focus is lifted and larger, so a viewer always knows where they are.
  [Apple][a-tv]
- Nothing that matters within 5 % of the edge of the screen. [Google][g-tv]

[a-buttons]: https://developer.apple.com/design/human-interface-guidelines/buttons
[a-a11y]: https://developer.apple.com/design/human-interface-guidelines/accessibility
[a-sheets]: https://developer.apple.com/design/human-interface-guidelines/sheets
[a-bars]: https://developer.apple.com/design/human-interface-guidelines/toolbars
[a-back]: https://developer.apple.com/videos/play/wwdc2020/10052/
[a-boxes]: https://developer.apple.com/design/human-interface-guidelines/boxes
[a-corner-insets]: https://developer.apple.com/documentation/swiftui/geometryproxy/containercornerinsets
[a-lists]: https://developer.apple.com/design/human-interface-guidelines/lists-and-tables
[a-toggles]: https://developer.apple.com/design/human-interface-guidelines/toggles
[a-fields]: https://developer.apple.com/design/human-interface-guidelines/text-fields
[a-data]: https://developer.apple.com/design/human-interface-guidelines/entering-data
[a-settings]: https://developer.apple.com/design/human-interface-guidelines/settings
[a-alerts]: https://developer.apple.com/design/human-interface-guidelines/alerts
[a-motion]: https://developer.apple.com/design/human-interface-guidelines/motion
[a-tv]: https://developer.apple.com/design/human-interface-guidelines/designing-for-tvos
[g-a11y]: https://developer.android.com/guide/topics/ui/accessibility/apps
[g-bars]: https://developer.android.com/develop/ui/compose/components/app-bars
[g-buttons]: https://m3.material.io/components/buttons/guidelines
[g-card-view]: https://developer.android.com/reference/androidx/cardview/widget/CardView
[g-cards]: https://m3.material.io/components/cards/guidelines
[g-dialogs]: https://m3.material.io/components/dialogs/guidelines
[g-settings]: https://developer.android.com/design/ui/mobile/guides/patterns/settings
[g-tv]: https://developer.android.com/design/ui/tv/guides/styles/layouts
[w]: https://www.w3.org/TR/WCAG22/
