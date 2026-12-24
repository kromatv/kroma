---
name: interface-design
description: Design, review or fix a screen so it is clear, aligned and usable by everyone. Covers reading the screen as it is drawn, the layout rules for cards, buttons, forms, settings and long text, what Apple, Google and WCAG ask for with a link to each, and how to prove the result with before and after pictures. Use before laying out or changing any screen, form, dialog, list or player, and when someone says an interface is ugly, basic, cramped, cut off or inconsistent. Triggers - "improve the UI", "fix this layout", "the text is cut off", "buttons are misaligned", "it looks bad on mobile", "review this screen", "is this accessible", "c'est moche", "améliore l'UX".
---

# Interface design

A screen is good when someone who has never seen it does what they came for without
stopping to read it. Most ugly screens are not short of decoration. They are short of
alignment, of one clear action, and of room for their longest text.

## The project's rules come first

Look for the project's own layout rules and design system before anything here, and
follow them where they differ. Then read
[`references/conventions.md`](references/conventions.md): what the platforms ask for,
each with its page. Cite the page when you argue from one.

## 1. Look before you judge

- See the screen drawn, at the width people use, with real content. Code tells you
  what was meant, not what is there.
- Take every state: empty, loading, one item, many, an error, the longest language
  the product ships, text at twice its size.
- Look at 320, 390, 820 and 1280 px wide, and a phone on its side when the screen
  plays something.
- Look at its neighbours. A screen that is fine alone and unlike the next one is a
  defect.

## 2. Name each defect

Write each as: what is wrong, the rule it breaks, where it is drawn. Go in this
order, since the first ones hide the rest:

1. **Can it be used.** Text cut off, a control out of reach, under 44 px, covered,
   or with no name.
2. **What is it for.** No main action, or several. Something that destroys beside
   something that saves.
3. **Do things line up.** One edge for the text, one for the controls. The same gap
   between the same things.
4. **Do the same things look the same.** One size of button to a line, one kind of
   card, one kind of title.
5. **Is it calm.** Cards inside cards, borders beside borders, a hint longer than
   what it explains.

Leave taste for the end, and say that it is taste.

## 3. Fix it where it is drawn

- A defect seen on one screen and drawn by a shared part is fixed in the part. Count
  the screens that use it first, and look at three of them after.
- No size written for one screen. If the part cannot do what the screen needs, the
  part learns it.
- Take away before you add. A border, a card, a sentence or a button less is usually
  the fix.
- A width, a gap or a number of columns is given for each breakpoint. A number that
  is right at one width is a defect at the others.

## 4. Check it

- The same picture before and after, side by side, at each width you changed.
- The longest label and the longest language still fit.
- With the keyboard alone: everything is reached, in the order it is read, and the
  focus is seen.
- With a screen reader's eyes: every control has a role, a name and a state.
- Contrast measured, not guessed.
- The project's own tests, and one that fails if the defect comes back.

## Report

What was wrong, what changed, the pictures, and what you left and why. No tour of the
principles.
