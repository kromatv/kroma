# Watch together

People watch one film or episode at the same moment, each on their own device.
The module answers the core's `together` point and holds the rooms. The core's
`/api/together/*` routes check that everyone may see the title before they ask
it anything, so the module trusts the people it is sent and checks only who is
in a room or invited to it.

Layout: `server/` (the crate), `migrations/` (the room table), `locales/` (the
invitation's words), `module.json` (manifest). The behaviour is
`docs/spec/playback/together.md`, and the design
`docs/rfcs/1289-watch-together.md`.

## A room

Each room is one row of the module's own database, kept whole as JSON: its
title, phase, anchor, seq, members (with when each was last heard from and
their recent stalls) and the people invited. Messages are never stored. A
reaction goes to every member but its sender. A message goes to the same
people except anyone whose session wears the Kids experience.

Every change bumps `seq` and goes to each member as a `together.room` frame on
their event socket, with the whole room and, for a banner, who did what. A
command based on an older seq than the room's last play, pause, seek or hold
changes nothing. A member's own player changing state bumps the seq too, but
leaves the others' commands current.

- A play is scheduled 300 ms ahead. The rule is the slowest member's one-way
  delay plus 150 ms, between 200 and 600 ms, but no member reports a delay yet.
- A pause holds everyone on the position its sender names.
- A seek holds everyone in `starting` on the new spot until every member who
  is not away reports `watching` at that seq, or 8 seconds pass. Whoever is
  still loading is then `catchingUp`.
- A join puts the joiner in `loading` where the others are. The room plays on.
- A room holds 8 people at most, members and open invitations together. A
  start past that is refused, and so is a join that would pass it. An invite
  keeps the first people who fit.
- A stall while playing holds everyone in `waiting` until that stream is ready
  again, 8 seconds at most. Someone who stalled 3 times in 2 minutes is not
  waited for until 2 minutes pass without a stall, and someone away never is.
- A member silent for 2 minutes is gone. When the last member leaves or goes,
  the room ends: the final frame goes to them and to everyone invited, and
  every invitation settles.

The component cannot sleep between calls, so `on_enable` starts a sweep that
settles what time alone changes (a hold that ran out, a member gone silent)
every 2 seconds while a room is open, and waits for the next room otherwise.
Every call settles the same things first, for the room it reaches.

## Invitations

An invitation is a notification of the module's own type,
`tv.kroma.together/invited`, under *media*. It names the inviter as its actor
and links to `/together/<room>`. *Join* opens that link, and *Not now* posts
`/api/together/rooms/<room>/decline`, a core route the host lets a module's
button call, so a Kids session can decline too. Both buttons say a verb
(`join`, `later`), so every client draws them in its own words and a phone can
put them on its banner. An invitation is time sensitive, so a television shows
it over what is playing, and it asks nothing six hours after it was sent.

Each invited person's notification has its own subject, so a join or a
decline settles that person's only. The end of the room settles them all.
