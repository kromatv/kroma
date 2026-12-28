# Watching together

Status: **AGREED**. Not released yet: the web and the phone hold most of it. A television joins
from the invitation and plays in step, and has the rest to come. Talking and faces work on a
computer and on a phone, and a television plays the voices and shows the faces. The design and
the reasons for it are in [RFC 1289](../../rfcs/1289-watch-together.md).

People on one server watch the same film or episode at the same moment, each on their own
screen and in their own home. It is meant to feel as simple as watching alone: one button to
start, nothing to set up, and the player people already know. Watching together adds a few
things on screen and changes nothing else.

A person here is an account, which is what the profile picker shows, Kids profiles included
([`accounts/kids.md`](../accounts/kids.md)). Each person still plays their own stream
([Multiple clients at once](README.md#multiple-clients-at-once)), and who may see a title is
decided as everywhere else ([`accounts/`](../accounts/)). People can also talk and show their
faces while they watch ([Talking and faces](#talking-and-faces)).

## Starting and inviting

Status: **AGREED**

**PLAY-87** (AGREED) - A title page offers *Watch together* beside *Play*, and the player offers
it for what is already playing.

**PLAY-88** (AGREED) - *Watch together* opens one list of people with *Start*. There is no
setting to choose, no waiting room and no countdown.

**PLAY-89** (AGREED) - The list holds only people who may see the title, after their library
visibility (ACCT-21) and their maturity ceiling (ACCT-110). Someone who may not is left out, so
nobody is invited into a refusal.

**PLAY-90** (AGREED) - *Start* plays the title at once for the person who started. Nobody waits
for the people invited.

**PLAY-91** (DRAFT) - At most 8 people watch together, and the list says so once it is full. No
other limit applies (PLAY-45). The number is settled once a group of four has watched on a real
server.

**PLAY-92** (AGREED) - An invited person is told through their notifications (ACCT-186), with
two actions: *Join* and *Not now*.

**PLAY-93** (AGREED) - A television that is switched on shows the invitation as a prompt on
screen, with the same two actions. It is not an inbox row (ACCT-61).

**PLAY-94** (AGREED) - *Join* opens the title where the others are, already in step with them.

**PLAY-95** (AGREED) - An invitation settles under ACCT-52 for everyone invited once everyone
has stopped watching.

**PLAY-96** (AGREED) - An invitation settles for one person once they join from any of their
devices.

**PLAY-97** (AGREED) - While the people who invited someone are still watching, a *Watching
together now* row at the top of that person's home shows it, so *Not now* is never final.

**PLAY-98** (AGREED) - Who is watching what together is visible only to the people watching, the
people they invited and whoever opens a link one of them shared (PLAY-170).

**PLAY-170** (SHIPPED) - Someone watching can also share a link. Whoever opens it, with an account
on that server that may see the title, joins without an invitation of their own. No link lets
anyone in before someone watching shares it, and it stops working once everyone has stopped
watching.

## While watching

Status: **AGREED**

**PLAY-99** (AGREED) - Anyone watching can play, pause and seek, and it happens for everyone.
Nobody holds more control than the others.

**PLAY-100** (AGREED) - Anyone watching can skip the intro or the credits, or go to the next
episode, and it happens for everyone.

**PLAY-101** (AGREED) - The player shows who is watching, and from there a person can invite
someone else.

**PLAY-102** (AGREED) - From the same place, a person can leave.

**PLAY-103** (AGREED) - A shared action is announced to the others in a short banner that names
who did it, such as *Ana paused*.

**PLAY-104** (AGREED) - The person who acted sees no banner for their own action.

**PLAY-105** (AGREED) - A banner never covers subtitles.

**PLAY-106** (AGREED) - A pause stops everyone on the frame the person who paused was seeing.

**PLAY-107** (AGREED) - Audio track, subtitles and their size, volume and picture in picture
belong to each person and change nothing for the others.

**PLAY-108** (AGREED) - Dragging along the timeline previews on that person's screen alone.
Letting go moves everyone.

**PLAY-109** (AGREED) - On a player that can change its playback speed, everyone sees the same
frame within 100 ms, at least 95% of the time.

**PLAY-110** (AGREED) - On a player that can only jump, such as some televisions' built-in
players, everyone sees the same frame within 500 ms, at least 95% of the time.

**PLAY-111** (AGREED) - A player that drifts comes back by playing faster or slower, never by
more than 5%.

**PLAY-112** (AGREED) - A player that is more than 1.5 seconds off jumps to where the others
are, aiming ahead by how long its own jumps take, rather than catching up by speed.

**PLAY-113** (AGREED) - Each person's progress and *watched* mark stay their own and advance as
they would watching alone (PLAY-47).

**PLAY-114** (AGREED) - A shared seek backwards never lowers anyone's stored progress (PLAY-47).

## When something goes wrong

Status: **AGREED**

**PLAY-115** (AGREED) - When one person's stream stalls, everyone pauses under a banner naming
who they wait for, and plays on together once that stream is ready again.

**PLAY-116** (AGREED) - The others wait 8 seconds at most. Then they play on under a banner that
says the person will catch up, and that person catches up on their own when they can.

**PLAY-117** (AGREED) - Someone whose stream stalled 3 times in 2 minutes is not waited for
again until it has played for 2 minutes without stalling.

**PLAY-118** (AGREED) - Someone who steps away, with the app in the background or a phone call
coming in, is not waited for. Coming back puts them on the moment the others are at.

**PLAY-119** (AGREED) - A player that loses its connection keeps playing on its own.

**PLAY-120** (AGREED) - When the connection returns, the player falls back in step without a
word.

**PLAY-121** (AGREED) - Someone silent for 2 minutes is shown as gone: they leave the list of who
is watching and no longer count toward the limit (PLAY-91).

## Leaving and the end

Status: **AGREED**

**PLAY-122** (AGREED) - Leaving, or closing the player, stops only the person who left. The
others keep watching and are told who left.

**PLAY-165** (AGREED) - A person watches together on one device at a time. Opening the room on
a second one moves them there: the first pauses and says so, and closing it takes nobody out.

**PLAY-123** (AGREED) - Watching together ends when the last person leaves.

**PLAY-124** (AGREED) - At the end of an episode, the next one starts for everyone, after the
same countdown a person watching alone sees.

**PLAY-125** (AGREED) - Anyone can say *Not now* during that countdown. It stops the next
episode for everyone, who stay together on the episode that ended, and anyone can start the
next one later.

**PLAY-126** (AGREED) - After the last episode of a show, or the end of a film, nothing starts
on its own.

**PLAY-127** (AGREED) - Someone who may no longer see the title being watched, or may not see
the next one, is told why and leaves. The others go on.

**PLAY-128** (AGREED) - An invited person whose app is too old to watch together is told to
update it when they press *Join*.

## Reactions and messages

Status: **AGREED**

**PLAY-129** (AGREED) - A person can send a reaction. There are six: heart, laugh, wow, sad,
fire and star, drawn in colour as faces and never as emoji.

**PLAY-130** (AGREED) - A reaction pops up over the picture, floats up with the sender's name
and fades, in under three seconds. Several sent together float side by side. It never leaves the
picture, however small the picture is.

**PLAY-162** (AGREED) - The person who sends a reaction sees it float at once, with no name
under it.

**PLAY-163** (AGREED) - Reactions show only over the picture. The conversation keeps messages
and what people did, never reactions.

**PLAY-131** (AGREED) - On a phone or a computer, people can write short messages to everyone
watching.

**PLAY-132** (AGREED) - A message from someone else shows as a banner. Until the person opens
the messages, the button that opens them shows a dot.

**PLAY-133** (AGREED) - Messages last only as long as people are watching together and are gone
once they stop. Nothing of them is kept.

**PLAY-134** (AGREED) - A television shows the others' reactions and messages, and sends
neither. People send theirs from a phone or a computer.

**PLAY-135** (AGREED) - A Kids profile watches together on titles under its ceiling. It sends
and sees reactions, and neither sends nor sees messages (see
[`accounts/kids.md`](../accounts/kids.md)).

## Talking and faces

Status: **AGREED**. Talking and faces are built on a computer and on a phone. Android TV
and Apple TV play the voices and show the faces, and so do Samsung and LG televisions when
their system can.

People watching together can talk while they watch, and show their faces, the way a call
does beside a film. On a phone or a computer, the player gains a microphone button and a
camera button, and nothing else changes: audio track, subtitles and volume stay each
person's own (PLAY-107).

**PLAY-142** (AGREED) - On a phone or a computer, a person can turn on their microphone, and
everyone watching with them hears them.

**PLAY-168** (AGREED) - Where the picture is too narrow for its title and every button of the
room, as on a phone held upright, the player keeps the reactions and the button that opens the
messages. The microphone and the camera are with the messages, and the microphone joins the
player's buttons once the person has talked. While the messages are open, the player shows none
of the room's buttons.

**PLAY-143** (AGREED) - The microphone and the camera are off whenever a person joins,
rejoining included. Nothing turns them on but that person.

**PLAY-144** (AGREED) - Turning the microphone off stops the others hearing that person at
once.

**PLAY-145** (AGREED) - The list of who is watching (PLAY-101), and every face the player
shows, marks whoever is talking at that moment.

**PLAY-146** (AGREED) - While someone talks, the film plays about half as loud on everyone
else's screen, and at its full volume again once they stop. The volume each person set does
not change (PLAY-107).

**PLAY-147** (AGREED) - On a computer, the first time a person turns their microphone on in a
room, the player suggests headphones, so the others do not hear the film again through them.

**PLAY-148** (AGREED) - On a phone or a computer, a person can turn on their camera. The others
see the face of each person whose camera is on in a small round tile over the picture.

**PLAY-149** (AGREED) - On a phone or a computer, each person can move the face tiles to any
corner of their own screen. A television keeps them in one corner, clear of its controls.

**PLAY-150** (AGREED) - At most four cameras are on at once in a room, because every face goes
to every other screen. A fifth person who turns theirs on is told the room has four, and
their camera stays off.

**PLAY-164** (AGREED) - On a phone, the camera goes off when the person leaves the app, and
back on when they return.

**PLAY-151** (AGREED) - A person talks from one device at a time. Turning the microphone or
the camera on from a second device turns both off on the first.

**PLAY-152** (AGREED) - A device never plays the voice of its own account: someone who
watches on a television and talks through their phone does not hear themselves.

**PLAY-153** (AGREED) - A television plays the others' voices and shows their faces, and
sends neither. Someone on a television talks from their phone (PLAY-138).

**PLAY-154** (AGREED) - A television that cannot play voices still marks who is talking in the
list of who is watching.

**PLAY-155** (AGREED) - A Kids profile has no microphone or camera in a room, and hears and
sees no one's (see [`accounts/kids.md`](../accounts/kids.md)).

**PLAY-156** (AGREED) - Nothing anyone says or shows is recorded or kept.

**PLAY-157** (AGREED) - Only the people watching together hear and see each other. The server
they watch from neither hears nor sees them.

**PLAY-158** (AGREED) - When a device refuses the microphone or the camera, the player says so
and where to allow it, and the person keeps watching.

**PLAY-159** (AGREED) - A voice or a face that drops comes back on its own once the network
allows. The film never waits for one.

**PLAY-160** (AGREED) - Nobody can turn off someone else's microphone or camera.

**PLAY-161** (AGREED) - Leaving, closing the player, or being shown as gone (PLAY-121) turns
that person's microphone and camera off.

## On a television

Status: **AGREED**. A television joins from the invitation, its home, a phone or a computer, and
plays in step. Its person reacts, writes and talks from the phone meanwhile.

**PLAY-136** (AGREED) - A television joins from the invitation prompt (PLAY-93), or from the
*Watching together now* row on its home (PLAY-97).

**PLAY-137** (AGREED) - Someone watching together on a phone or a computer can send it to a KROMA
television, and take it back. The television plays on from the same place with the others, and
the first device stops playing. This is the one handoff between devices KROMA offers (PLAY-48).

**PLAY-138** (AGREED) - After moving onto a television, the phone stays that person's remote, and
the place where they react, write and talk.

**PLAY-166** (AGREED) - While someone on a television talks through their phone, the others'
voices play on the phone and not on the television, so that nobody hears their own voice come
back. The faces stay on the television. The voices play there again once that microphone is off.

**PLAY-167** (AGREED) - Beside a television that cannot play voices (PLAY-154), the phone that
steers it plays them.

## Part of every server

Status: **AGREED**

The first design made watching together an optional part of a server, which an admin could
leave out or remove while people watched (PLAY-139, PLAY-140, both retired). Every server now
holds it, so there is nothing to leave out.

**PLAY-141** (AGREED) - A client facing a server from before watching together offers no
*Watch together* and shows no room. It still plays every title alone.
