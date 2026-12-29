# The importer point

An importer is a module that reads another media server and describes its
household: libraries, users, watch state and plays. It writes nothing to KROMA.
The core decides what each thing becomes and does every write, so an importer
declares no slice of the core database and never sees an account.

In `module.json`, an importer declares its answer, its own database for the
sign-in with no `core` grant, and the network it reaches:

```json
"contributes": [
  { "point": "importer",
    "label": "Other server",
    "fields": [
      { "key": "url", "label": "field.url", "type": "string", "required": true },
      { "key": "username", "label": "field.username", "type": "string", "required": true },
      { "key": "password", "label": "field.password", "type": "string", "secret": true }
    ] }
],
"storage": {},
"permissions": {
  "net": { "connect": [{ "purpose": "import", "to": ["lan", "public"] }] }
}
```

`label` is the name the owner picks the importer by. `fields` is the sign-in
form, and the host draws it: an importer ships no frontend. An importer whose
sign-in is a page of the other vendor declares no field and answers `pending`.

The core calls eight methods at `POST /_port/importer/<method>`, each with the
port token. Each answers the usual envelope, `{ "Ok": ... }` or
`{ "Err": "why" }`. The contract is the `importer` entry of
[`server/crates/kroma/points/core.json`](../../server/crates/kroma/points/core.json),
and a module on the `kroma` crate answers it by implementing
`kroma::points::importer::Provider` (see [Points](points.md)).

These rules hold for all eight methods:

- **An id is an opaque string of the other server.** It is never empty and at
  most 512 bytes, and the core sends back exactly what the importer gave. A
  sign-in, a pending sign-in, a server, a library, a user, a title and a play
  each have one. A cursor may be 2048 bytes.
- **A name says its unit.** A field ending in `Ms` is milliseconds. A field
  ending in `At`, and `changedSince`, are unix seconds.
- **Every field but an id may be left out.** A missing boolean is false, a
  missing list is empty, and a missing number or string is unknown. The core
  ignores a field it does not know. An importer must do the same, because a
  later core sends more.
- **The core bounds an answer before it parses it**, and refuses the whole
  answer past the bound: 16 KiB for `discover`, 64 KiB for `connect`, 2 MiB for
  `survey`, 4 MiB for a page and 4 KiB for `unlock` and `forget`. `discover`
  has 10 seconds, `connect` and `unlock` 60, `forget` 30, and the others 120.
- **The sign-in is the importer's to keep.** Store it in the module's own
  database. The core holds the `signIn` reference and nothing else, so removing
  the module removes the sign-in.

## `discover`

The core asks which servers of its kind the importer finds on the local
network, and how long to look:

```json
{ "waitMs": 1500 }
```

```json
{ "servers": [{ "id": "srv", "name": "Living room", "address": "http://192.168.1.2:8096" }] }
```

`address` is required here, a plain `http://` or `https://` address, and the
core refuses an answer with more than 32 servers. When the importer's form has
a field keyed `url`, the owner can pick a found server to fill it in. A server
a sign-in later lists under the same `id` is marked as found on the network.
An importer that cannot look answers `Err` with the reason, and the owner sees
no server and types the address. Looking needs a `net.connect` entry with a
`proto`, see [raw sockets](runtime.md#raw-sockets):

```jsonc
{ "purpose": "discovery", "to": ["lan"], "ports": [7359], "proto": ["udp"] }
```

[`lan-probe`](https://github.com/kromatv/modules/tree/main/modules/lib/lan-probe),
a crate of kromatv/modules, sends one question to a broadcast address or a
multicast group and collects the answers until the wait runs out. Take the
answer's host from the address it came from rather than from what it says, so
a device on the network cannot point the owner's password somewhere else.

## `connect`

The core sends the form the owner filled, by field key:

```json
{ "fields": { "url": "http://nas:8096", "username": "ana", "password": "..." } }
```

or the id of a sign-in in progress, to ask how it stands:

```json
{ "pending": "p-7" }
```

The importer answers one of three:

```json
{ "status": "ready", "signIn": "s-1",
  "servers": [{ "id": "srv", "name": "Living room", "address": "http://nas:8096" }] }
```

```json
{ "status": "pending", "pending": "p-7",
  "url": "https://account.example/link?code=ABCD", "expiresAt": 1700000900 }
```

```json
{ "status": "refused", "reason": "credentials", "message": "wrong password" }
```

- **`ready`**: the importer has stored the sign-in and names it `signIn`.
  `servers` are the servers that sign-in reaches. `address` is where the
  importer reaches the server, so that the owner recognises it, and may be left
  out.
- **`pending`**: the owner has to finish on a page of the other vendor. `url`
  must be a plain `https://` address, or the core refuses the answer. While the
  owner waits, the core calls `connect` again with that `pending` id, and the
  importer asks the vendor at that moment: a component does not run between
  calls. `expiresAt` says when to stop asking.
- **`refused`**: `reason` is one of the keys below, and the core reads a reason
  it does not know as `other`. `message` is for the owner, in the importer's
  words. The core keeps 300 characters of it.

| `reason` | Means |
| --- | --- |
| `credentials` | the other server refused the name, the password or the token |
| `unreachable` | nothing answered at the address |
| `notAdministrator` | the sign-in works, and is neither the owner nor an administrator |
| `expired` | the sign-in in progress ran out, or the importer does not know that `pending` id |
| `unsupported` | the other server is a version the importer cannot read |
| `other` | anything else |

A sign-in the other server refuses is a `refused` answer. `Err` is for a failure
of the importer itself.

## `survey`

```json
{ "signIn": "s-1", "server": "srv" }
```

```json
{
  "libraries": [
    { "id": "1", "name": "Films", "kind": "movies", "folders": ["/data/movies"] }
  ],
  "users": [
    { "id": "42", "name": "Ana", "email": "ana@example.org", "signedIn": true,
      "allLibraries": false, "libraries": ["1"],
      "finerLimits": ["rating"],
      "stateLocked": true, "stateNeeds": "pin" }
  ],
  "counts": { "titles": 1204, "states": 311, "plays": 5020 },
  "leftBehind": ["playlists", "collections"]
}
```

- A library's `kind` is `movies`, `shows`, `mixed` (films and shows together) or
  `other`. `other` is every kind KROMA does not play, and the core reads a kind
  it does not know as `other`. `folders` are the paths as the other server sees
  them. The core takes none of them as a path of its own machine: the owner
  confirms where each one is, and the core reads a title's `paths` through the
  folder that holds them.
- `signedIn` marks the one user the sign-in belongs to.
- `allLibraries` says the user could see every library. Otherwise `libraries`
  lists the ids of the ones they could see. A user with neither saw none, which
  is why a missing `libraries` is never read as "all".
- `finerLimits` names what limited the user beyond libraries: `rating`, `label`,
  `tag`, or a key of the importer's own. One entry is enough for the import to
  give that user no library until the owner chooses.
- `stateLocked` says the importer cannot read this user's watch state.
  `stateNeeds` names what would open it, as a stable key such as `pin`, which
  the owner gives through [`unlock`](#unlock). Leave `stateNeeds` out when
  nothing the owner can give opens it.
- `counts` are what the review screen shows. Leave a count out when it is not
  cheap to get: a missing count is "not counted", and 0 is "none".
- `leftBehind` holds stable keys for what the server holds and an import does
  not bring: `playlists`, `collections`, `watchlist`, `liveTv`, `plugins`. Name
  only what is there. A key in `finerLimits` or `leftBehind` is at most 64
  bytes.

## `titles`

```json
{ "signIn": "s-1", "server": "srv", "library": "1", "cursor": "c-1", "limit": 500 }
```

No `cursor` asks for the first page. Answer at most `limit` rows: the core
refuses a page with more, and a page has to fit a module call's own limits.

```json
{
  "titles": [
    { "id": "t1", "kind": "movie", "paths": ["/data/movies/Heat (1995)/Heat.mkv"],
      "title": "Heat", "year": 1995, "ids": { "tmdb": "949", "imdb": "tt0113277" } },
    { "id": "t2", "kind": "episode", "paths": ["/data/shows/The Wire/S01E03.mkv"],
      "title": "The Buys", "season": 1, "episode": 3,
      "series": { "title": "The Wire", "year": 2002, "ids": { "tmdb": "1438" } },
      "ids": { "tvdb": "127396" } }
  ],
  "next": "c-2"
}
```

- `kind` is `movie`, `episode` or `series`. The core skips a title of any
  other kind.
- A `series` is a whole show. Its `title`, `year` and `ids` are the show's, and
  it has no `paths`. List one where the other server lets a person mark a show
  as a favourite: `states` then answers a row for it, and the core reads
  `favourite` alone from that row.
- `paths` are the title's files as the other server sees them. A title kept in
  two versions has two.
- `title`, `year` and `ids` are the title's own. For an episode they are the
  episode's, `series` holds the show's title, the year it started and the show's
  ids, and `season` and `episode` are numbers.
- `ids` holds `tmdb`, `imdb` and `tvdb`, each a string as that catalogue writes
  it (`"949"`, `"tt0113277"`).
- The core keeps a film's `ids`, and for an episode the `ids` of its `series`,
  as what each file in `paths` is, and matches the file to that title ahead of
  its name. One id is enough. Without `tmdb` the core asks TMDB by `imdb`, then
  by `tvdb`. An episode whose `series` has no id keeps nothing.
- `next` is the cursor of the next page. Leave it out on the last one. A page
  may be empty and still carry `next`.
- A cursor names one page. When a read gives a `next` it already gave, the core
  ends the import with an error instead of reading the same pages again.

## `states`

```json
{ "signIn": "s-1", "server": "srv", "user": "42", "library": "1",
  "cursor": "c-1", "changedSince": 1700000000, "limit": 500 }
```

```json
{
  "states": [
    { "title": "t1", "watched": true, "playCount": 3, "positionMs": 1234000,
      "durationMs": 10200000, "lastPlayedAt": 1700000000, "favourite": true }
  ],
  "next": "c-2"
}
```

One row per title the user has a state for, by the `id` that `titles` gave.
A favourite on a `series` goes to the person's list on the show here that has
its ids, or failing that its title and year. A series that matches no show here
is counted as unmatched in the report, like any other row.
`positionMs` is where the user stopped, and `durationMs` is the length of the
title as the other server knows it. `changedSince` asks only for the states that
changed at or after that time. An importer that cannot filter answers every
state, and the core's merge makes a repeat harmless. The paging is the same as
for `titles`.

`lastPlayedAt` is what the merge compares. A state newer than the one KROMA
holds for the same person and title comes over, and KROMA's wins a tie. A state
with no `lastPlayedAt` only fills what KROMA does not hold, so give the time
wherever the other server records one. The core reads a time more than five
minutes ahead of its own clock as no time, and a time ahead by less as its own
clock's, so a server whose clock runs ahead moves nobody back. It drops a
`positionMs` past `durationMs`.

`watched: false` removes nothing: a title KROMA has as watched stays watched. A
`watched: true` newer than the resume point KROMA holds takes that resume
point's place, as it does when the person marks the title as watched on KROMA.

What a person removed on KROMA, a watched flag, a resume point or a favourite,
does not come back with a `lastPlayedAt` at or before the removal. So answer the
time the other server recorded, and not the time a row last changed: a row that
changed for another reason must not look like a new play.

The core sends `changedSince` once it has read the same states to their last
page. It is the time that read began, less a day, so a server whose clock runs
behind the core's loses no change. The core skips a row that comes back as it
was.

## `plays`

```json
{ "signIn": "s-1", "server": "srv", "cursor": "c-1", "changedSince": 1700000000, "limit": 500 }
```

```json
{
  "plays": [
    { "id": "p1", "user": "42", "title": "t1", "playedAt": 1700000000, "durationMs": 9000000 }
  ],
  "next": "c-2"
}
```

One row per play, for every user of the server. `id`, `user`, `title` and
`playedAt` are required. The `id` of one play must be the same on every call,
because it is how a second import skips that play. `durationMs` is how long the
play lasted. Leave it out when the server kept none.

The `id` is all that makes a play the same play. Two rows with two ids are two
plays in watch history, also when they name one user, one title and one second.
A play KROMA already has is never written again, so a row that comes back with
the same `id` and another `playedAt` changes nothing: a server that keeps only
the last play of a title puts the time in the `id`. The core reads a `playedAt`
before 1970, or more than five minutes ahead of its own clock, as no time and
does not bring that play. A time ahead by less is logged as its own clock's
time. A play with no `durationMs`, or one longer than a week, counts for the
runtime of its title wherever KROMA adds up time watched.

## `unlock`

```json
{ "signIn": "s-1", "server": "srv", "user": "44", "pin": "4821" }
```

The owner typed `pin` on the review screen for a user `survey` listed with
`stateLocked` and `stateNeeds: "pin"`. The core sends it once and keeps it
nowhere, and an importer must do the same: keep what the PIN opened, under the
sign-in, so that a later `survey` lists the user without `stateLocked` and
`states` reads them. Never echo the PIN in an answer or an `Err`; the core
masks it anyway.

```json
{ "status": "unlocked" }
```

```json
{ "status": "refused", "reason": "pin", "message": "..." }
```

| `reason` | Means |
| --- | --- |
| `pin` | the other server did not take that PIN |
| `notLocked` | this importer locks nothing for that user, so there is nothing to open |
| `credentials` | the other server no longer takes the sign-in |
| `unreachable` | nothing answered |
| `other` | anything else |

A wrong PIN is a `refused` answer, which the review screen shows. An importer
whose server locks no user answers `notLocked` to every `unlock`. The core
refuses an empty PIN, or one past 64 characters, without calling the importer.

## `forget`

```json
{ "signIn": "s-1" }
```

The importer deletes the sign-in and answers `{ "Ok": null }`. A sign-in it does
not hold is already forgotten, so that is `Ok` too.
