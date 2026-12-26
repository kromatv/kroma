# Notifications

Status: **SHIPPED** in part. Sections carry their own status below, and requirements carry
theirs: the inbox ships, while what a row knows about itself is agreed and not built.

What the server tells a person about, where they read it, and what it is allowed to cost
them in attention. A household server has few people and few events, so the bar is high: a
notification nobody acts on is one that should not have been sent.

## What a person is told about

Status: **SHIPPED**, except ACCT-186, which is **AGREED**.

**ACCT-36** (SHIPPED) - A notification belongs to an **account**, not to a device. Every
screen signed into that account shows the same inbox and the same badge, and reading a row on
one of them reads it on all of them.

**ACCT-37** (SHIPPED) - The occasions are these, and a person hears only the ones addressed
to them:

| What happened | Who hears it |
|---|---|
| Someone requested a title | Admins who handle requests |
| A request was approved, denied, or became watchable | The person who requested it |
| New titles arrived in the library | Everyone |
| New episodes of a show arrived | The people following that show |
| A title fits a person's taste (ACCT-213) | That person |
| A report was filed | Admins who handle reports |
| A report was answered or dismissed | The person who filed it |
| A job failed | Admins who run the server |
| A smaller download of a title is ready ([`surfaces/`](../surfaces/), SURF-66) | The people who asked for it |

A module's downloads and a disk filling up have names in the same vocabulary, and nothing in
the core raises them today. A module that owns downloads is what would.

**ACCT-186** (AGREED) - An invitation to watch together is addressed to the person invited
([`playback/together.md`](../playback/together.md), PLAY-92). It is a notification type of its
own, listed under the media category, so a person can mute invitations alone (ACCT-65).

**ACCT-38** (SHIPPED) - A notification is addressed to one account, to everyone, to the
holders of one permission, or to the people following one show. There is no way to be told
about another person's business: a request names its requester, and only they and the admins
who act on it hear about it.

**ACCT-39** (SHIPPED) - New media is announced as a **digest**, never per file. A scan that
adds four hundred films is one row, a run of new episodes is one row per show, and the first
digest on a library that already has contents announces nothing, so turning this on does not
greet everyone with the whole catalogue. The row of a scan that brought several films counts
them and names one: for each person, the one their home would put first
([`browse/`](../browse/), BROWSE-82), and the newest where they have already watched or turned
down every one.

**ACCT-213** (SHIPPED) - A person is told of a title they would like, one at a time: the first
their home would offer them among those they never opened, saved, turned down or were told of
in the last year, and may see ([`README.md`](README.md), ACCT-20, and [`kids.md`](kids.md),
ACCT-109). The row says what of it speaks to them, an actor, a director or a genre, when there
is one. It has a switch of its own under the media category (ACCT-65).

**ACCT-214** (SHIPPED) - A suggestion comes in the hour before the one the person usually sits
down to watch at, as their last month of viewing says, and never while they watch. Someone who
watched on fewer than four occasions in that month, or liked fewer than five titles, is told of
none.

**ACCT-215** (SHIPPED) - Two suggestions to one person are at least a week apart. Each of the
latest that they left alone doubles that, up to eight weeks, and one they played, saved or
liked brings it back to a week.

**ACCT-40** (SHIPPED) - A job that fails again on its next run says nothing. Only the first
failure of a run of them is told, because the second telling adds no fact and the first is
still unread.

**ACCT-41** (SHIPPED) - An admin can write a notification by hand and send it to one account,
to the admins or to everyone, seeing how it will read first. It goes out on the path a real
one takes, so each person's preferences still decide whether it reaches them
([`admin/`](../admin/)).

## What a row shows, and where it leads

Status: **SHIPPED**.

**ACCT-42** (SHIPPED) - A row says what happened in the reader's own language, names the
title, show or job it is about once, and carries that title's artwork where there is one. Its
heading says what happened and its text names what it is about, so neither repeats the other.
The wording is chosen when the row is read, so a person who changes language sees the rows
they already have in the new one.

**ACCT-43** (SHIPPED) - A row leads to the screen it is about, and opening it goes there. A
row with nowhere to go offers nothing rather than a link that fails.

**ACCT-44** (SHIPPED) - A row may carry up to a few actions, such as approving a request or
opening a title, and pressing one does that from the inbox without a detour through the
screen that owns it.

**ACCT-45** (SHIPPED) - A row records **what it is about** (a request, a title, an episode, a
job, a report, a download) and **who caused it**, and each client decides from that which of
its own screens to open. A client with no screen for that kind shows the row as a message
rather than leading nowhere.

**ACCT-46** (SHIPPED) - A destination is never frozen into a stored row. Renaming a screen
moves every row already sitting in an inbox, and a row whose subject only becomes reachable
later, such as a film that reaches the catalogue after its request was answered, starts
leading to it.

**ACCT-47** (SHIPPED) - The person a row names is read when the row is read, so a renamed
account or a new avatar shows on rows written before the change.

## Repeats

Status: **SHIPPED**

**ACCT-48** (SHIPPED) - Repeats of one thing read as one row with a count, so a run of
identical failures is a line saying how many.

**ACCT-49** (SHIPPED) - A repeat folds into the row the person already has: its count rises,
it comes back unread at the top of the inbox, and the banner it raises on a device replaces
the earlier one instead of stacking beside it. A repeat of something already settled starts a
new row, because it needs someone again.

**ACCT-50** (SHIPPED) - A folded group raises a banner at most once an hour, and repeats in
between update the inbox silently.

**ACCT-51** (SHIPPED) - A second telling of something a person already holds is dropped
rather than folded. A request that flips between partly and fully available tells its
requester once per real change, not once per flip.

## Rows that no longer need anyone

Status: **SHIPPED**

**ACCT-52** (SHIPPED) - A notification that asked for a decision stops asking once the decision
is made: its actions go, and it says who decided. This holds for every recipient, not only
the admin who acted, and for any subject that can settle: a request approved or denied, a
report closed, a job that succeeds after failing.

**ACCT-53** (SHIPPED) - A settled row is not deleted behind the reader's back. It stays where
it is and reads as settled, because "this was dealt with" is itself worth knowing.

**ACCT-54** (SHIPPED) - Settling a row leaves a banner already delivered to a device alone.
Taking it back would cost a second delivery per decision, and the inbox already reads as
settled.

## Buttons

Status: **SHIPPED** in part; each requirement carries its own.

**ACCT-187** (SHIPPED) - What a button does is decided where the row is kept. A device names
the row and the button it pressed, and nothing else.

**ACCT-188** (SHIPPED) - A press the row did not offer, such as one changed on the way or
naming a button the row lacks, is refused and changes nothing.

**ACCT-189** (SHIPPED) - A press acts with the rights of the person who pressed. A button that
leads to something they may not do is refused as a direct request would be, and the row stays
as it was. A Kids session pressing a button that leads into a module is refused this way
(ACCT-139).

**ACCT-190** (SHIPPED) - A button that answers from where the person is, such as approve or
not now, settles the presser's own row once the answer went through. When that answer decides
something others were asked about too, such as a request, ACCT-52 settles their rows as well.

**ACCT-191** (SHIPPED) - A button that goes somewhere leads there and settles nothing.

**ACCT-192** (SHIPPED) - Pressing any button reads the row.

**ACCT-193** (SHIPPED) - A row can settle for one person while the others who hold a row about
the same thing keep theirs. PLAY-96 settles an invitation this way.

**ACCT-194** (SHIPPED) - A notification can carry a moment after which it asks nothing. Past
it, the row reads as settled and offers no button.

**ACCT-195** (SHIPPED) - A press on a settled or expired row is refused.

**ACCT-196** (SHIPPED) - A notification that is already expired when it would be sent is sent
to nobody.

**ACCT-197** (SHIPPED) - A button can say one of ten verbs: open, watch, join, accept, approve,
try again, decline, deny, not now and dismiss. A button that says a verb reads in every
language the server offers without its sender writing the words.

**ACCT-198** (SHIPPED) - A banner on a phone shows a notification's first two buttons when both
say a verb.

**ACCT-199** (SHIPPED) - A new kind of notification shows its banner buttons on phones without
waiting for a new version of the app.

**ACCT-200** (AGREED) - The sender of a notification chooses how loudly it interrupts: quietly
into the list, as a banner, or as urgent.

**ACCT-201** (AGREED) - An urgent notification rings through a phone's focus modes where the
person allows it.

**ACCT-202** (SHIPPED) - A television that is on shows an urgent notification as a prompt with
its buttons. The invitation to watch together is one (PLAY-93).

## The inbox

Status: **SHIPPED** in part; each requirement carries its own.

**ACCT-55** (SHIPPED) - The inbox opens from the bell on any screen, lists rows newest first
under day headings, and filters down to the unread ones. A reader can mark a row read, put it
back to unread, or mark everything read at once.

**ACCT-56** (SHIPPED) - Every open screen agrees on the badge within a moment of one of them
changing it: reading a row on the phone drops the number in the browser.

**ACCT-57** (SHIPPED) - The badge counts rows the person has **not seen**: opening the panel
clears it, whether or not they then open each row. Each row still shows whether it was read,
and the unread filter still works on that.

A badge that counted unread rows stayed lit until every row had been opened one by one.
Unseen is the number a person can actually clear, which is what a badge is for.

**ACCT-58** (SHIPPED) - A reader **archives** a row rather than deleting it. An archived row
leaves the default list and stays findable, and can be brought back. The phone archives one row
at a time; the web panel archives every row already read at once.

**ACCT-59** (SHIPPED) - An inbox holds two hundred rows per person. Beyond that rows go in the
order ACCT-60 sets, so an inbox holds more only while the extra rows are unread.

**ACCT-60** (SHIPPED) - What goes first is archived rows, then the oldest rows that were read.
An unread row is never dropped for being old, so a burst of job failures cannot push out the
request nobody has answered yet.

**ACCT-61** (SHIPPED) - The inbox is on the web client and on the phone. The television has
none: it is a screen people watch from a sofa, and an inbox there is a list nobody can act
on ([`surfaces/`](../surfaces/)).

**ACCT-62** (AGREED) - The television routes no subject kinds. It gains them with the inbox,
if it ever gets one.

The one notification a television shows is an invitation to watch together, as a prompt while
it is switched on (PLAY-93), never as a row.

## Preferences

Status: **SHIPPED**

**ACCT-63** (SHIPPED) - Each person decides, per category (requests, media, reports,
downloads, server), whether it reaches their inbox and whether it reaches their devices.
Everything starts on, so a new category needs no visit to the settings to work.

**ACCT-64** (SHIPPED) - A category whose inbox switch is off writes no row at all. Muting is
not a filter over a pile that was kept anyway: what a person muted was never recorded against
their account.

**ACCT-65** (SHIPPED) - The same choice is available per notification type, a module's own
types included, listed under their category. A type the person never touched follows its
category, so nothing changes for someone who never opens the setting.

## Devices and banners

Status: **SHIPPED** in part; each requirement carries its own.

**ACCT-66** (SHIPPED) - A device asks to receive banners, and nothing is sent to a device that
did not. The person can send a test to their own devices to prove it works, and a device that
stops accepting is dropped rather than retried forever.

**ACCT-67** (SHIPPED) - A banner that cannot be delivered costs the banner, never the
notification. The row is written first and waits in the inbox whatever the device does.

**ACCT-203** (SHIPPED) - A banner on a phone shows the artwork its row carries, the poster of
the film or show it is about, on an iPhone as on Android. A picture that cannot be fetched in
time leaves the banner as it is, without one.

**ACCT-68** (AGREED) - Every delivery attempt is recorded with its outcome (delivered, failed,
muted, held back, device gone) and kept for thirty days, so "why didn't my phone ring?" has an
answer. A person sees their own devices' record and an admin sees the server's. Neither view
exposes a device's address.

**ACCT-204** (SHIPPED) - What a banner says is readable by the server that sends it and the
device that shows it, and by nobody that carries it in between. An app too old to open a
sealed banner still gets one, in the clear, and an app that learns to is sealed at its next
start with nothing to switch on.

**ACCT-212** (SHIPPED) - A banner is never empty. One whose words the device could not open says
that there is a new notification, in the reader's language, and a tap on it still opens the
app.

## What a module may send

Status: **SHIPPED**

**ACCT-69** (SHIPPED) - A module tells people through this same inbox rather than inventing
one. Its notifications obey the reader's preferences, reach their devices on the same terms,
and sit in the list beside the core's ([`modules/`](../modules/)).

**ACCT-70** (SHIPPED) - A module addresses the audiences the core addresses and no others: one
account, everyone, the holders of a permission, or a show's followers. It cannot invent a
reach of its own.

**ACCT-71** (SHIPPED) - A module declares the kinds of notification it sends and ships their
wording in each language it supports, so a module's row reads in the reader's language like a
core one. A kind it did not declare is refused rather than sent as raw text.
