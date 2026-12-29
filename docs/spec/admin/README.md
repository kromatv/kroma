# Admin

Status: **SHIPPED** in part. The dashboard and the watch-history screens are built; the
verbs around sources, users, jobs, backup and updates are decided. Every section and every
requirement carries its own status.

Running a KROMA server. The audience is one person with a NAS, not an operations team.
That framing decides everything below: expose little, default sanely, and never add a knob
without a reason a single hobbyist would recognise. Admin is the surface the owner touches
a handful of times a year, at install, when adding a source, when something breaks, and
should ask nothing of them the rest of the time.

## Chapters

Status: **SHIPPED**

The dashboard and the record it reads have their own chapters. Each states what one screen
must do; this file stays the landing page for running a server at all.

| Chapter | What it covers |
|---|---|
| [`dashboard-live.md`](dashboard-live.md) | What is playing now, the bandwidth chart, and the scope/range contract all three resource charts share |
| [`dashboard-resources.md`](dashboard-resources.md) | Processor and memory, and what KROMA's share of them means |
| [`dashboard-audience.md`](dashboard-audience.md) | Top viewers, and time watched over time |
| [`dashboard-most-watched.md`](dashboard-most-watched.md) | Which titles the household actually uses the server for |
| [`watch-history.md`](watch-history.md) | The full record, its own screen, and what the log keeps |
| [`watch-history-item.md`](watch-history-item.md) | The same record narrowed to one title |
| [`setup.md`](setup.md) | The guided setup a new owner is led through, and the checklist it leaves |
| [`import.md`](import.md) | Bringing a household over from Plex or Jellyfin |

## First-run

Status: **AGREED**

First-run requires the least that gets to a playing title, and offers the rest without
asking for it. The minimum path, in exact order:

1. **Open the server.** The owner reaches the web surface on their own network. No account
   exists yet, so nothing on the server can be reached or changed until the owner exists.
2. **Create the owner.** One account: a name and a credential. This account is the owner
   from the moment it exists. There is no separate "make me admin" step, and roles are
   [`accounts/`](../accounts/), not asked here.
3. **Add one source.** Point the server at one directory of movies or shows and tag its
   content kind. The initial scan starts immediately as a background job with visible
   progress, [`library/`](../library/); the catalogue fills as it goes.
4. **Play.** As soon as the first title matches, it is playable. First-run is over. The
   owner did not wait for the whole scan to finish.

Everything else is offered and nothing else is required: more sources, more users, module
installs, metadata providers, schedules, backups. A playing title takes two things, who owns
this and where the media is, because a first-time operator should reach one before they have
to make a single reversible decision. The guided setup
([`setup.md`](setup.md)) walks the owner through the rest, one skippable screen at a time,
and can begin by bringing another server over ([`import.md`](import.md)). Every choice it
offers has a sane default, so a server that only ever completes the minimum path is a
complete, correct server.

## Settings philosophy

Status: **AGREED**

Expose little. Every setting is a support burden, a migration liability and a way for one
person to break their own server at 1am, so the default posture is *no setting*. A knob
earns its place only when a real hobbyist has a real reason to turn it and no default can
serve both sides of that reason.

What is exposed: **sources** and their scan schedules ([`library/`](../library/));
**users** and invitations (below); **metadata provider** credentials where a provider needs
a key; **modules** and their configuration ([`modules/`](../modules/)); **server identity**
(a display name for the server on the network); the **home page**, for the kinds of row it shows
and their order ([`browse/`](../browse/)); and the **backup** controls (below).

What is deliberately not exposed: transcoding ladders, cache sizes and eviction policy,
thread and worker counts, database tuning, port and bind internals, log verbosity as a
routine control. These are chosen by the server from the host it finds itself on. The owner
of a NAS should not be tuning a transcode preset; if a default is wrong often enough to need
a knob, the default is the bug, and the fix is a better default, not a setting. A setting
that only exists because we could not decide is a decision deferred onto the user.

## Features

Status: **AGREED**

A setting asks how something should work. A feature is asked one thing only: who has it. A
household that never watches together should not carry the button, and an owner may want to
try something new alone before the others see it.

**ADMIN-233** (AGREED) - The owner chooses who has each feature the server lists: everyone,
the administrators, the people chosen by name, or nobody. The choice applies as it is made.

**ADMIN-234** (AGREED) - A finished feature is everyone's until the owner chooses. One still
being tried is listed apart, as a beta, and is nobody's until the owner gives it.

**ADMIN-235** (AGREED) - An account without a feature finds no trace of it in any app: no
button, no row, no invitation from someone who has it.

**ADMIN-236** (AGREED) - The server refuses a feature to an account that does not have it,
whatever the app asks.

**ADMIN-237** (AGREED) - A choice reaches every signed-in app without signing out, reloading
or restarting. An app that was asleep follows it when it wakes.

**ADMIN-238** (AGREED) - A choice survives an update and a return to the version before. A
version that does not know a feature leaves the choice as it was.

## Runtime versus deploy

Status: **AGREED**

The position: **favour runtime configuration.** For a single operator, "change it in the UI
and it takes effect" beats "edit a file and restart" every time, and the server carries its
own configuration in its own store so that a setting survives a reinstall (below) without the
owner reconstructing a config file by hand.

Deploy-time is reserved for the few things that genuinely cannot change safely while the
server runs: where the server's own data lives, what address and port it binds, and the
identity of the persistent store itself. These are the parameters a restart is *for*. They
are set once by whatever packaged KROMA for the host, [`surfaces/`](../surfaces/), and
are not surfaced as settings, because changing them is a redeploy, not a preference.

## Users

Status: **AGREED**

The owner manages who else may use the server. Four actions, kept deliberately small:

- **Invite.** The owner creates an invitation the new user redeems to set their own
  credential; the owner never sets or sees another user's password. Whether an invite is a
  link or a code is [`surfaces/`](../surfaces/); that a user sets their own secret is the
  product rule.
- **Remove.** The owner removes a user. This revokes that user's sessions and devices and
  destroys their account per [`accounts/`](../accounts/), but touches no media and does not
  affect anyone else's watch state.
- **Reset.** The owner triggers a credential reset for a user who is locked out; the user
  re-establishes their own secret. The owner resets access, never impersonates.
- **Make a Kids profile.** An admin creates a profile for a child, with a name, an avatar
  and a maturity ceiling, and no credential. Everything it may and may not do is
  [`accounts/kids.md`](../accounts/kids.md).

Roles, per-user library visibility, session lifetime and what survives an account deletion
are all [`accounts/`](../accounts/). This section is only the admin verbs.

### Credential reset

Status: **AGREED**

**ADMIN-79** (AGREED) - A reset is a single-use, time-limited link plus a short one-time
code. The link alone is not enough: the user opens the link and enters the code to choose
a new secret. The owner sees the code once, at minting, and reads it to the user by whatever
channel they trust. The code never travels the mail path, so intercepting the email gives
nothing.

**ADMIN-80** (AGREED) - The code is eight characters from a thirty-two-symbol alphabet with
no ambiguous glyphs. After five wrong attempts the reset is locked and the owner must mint
a new one. The code expires with the link.

**ADMIN-81** (AGREED) - A new reset invalidates any unused previous one for the same account.
Completing a reset ends every session and device for that account, so a stolen credential
dies with the old password. The owner never sees the new secret.

**ADMIN-82** (AGREED) - Delivery is the owner's choice, per server: copy the link and code
by hand, send the link through the operator's own mail server, or send the link through the
kroma.tv relay. The mail path never carries the code. The hand-copied link may embed it, so
a hand-delivered reset is one click for the user: the owner already holds both halves, and
their own channel is the trusted one. The operator's mail server settings can be validated
in place: a test sends a short probe to the owner's own address, proving host, credentials
and deliverability before a user's reset depends on them.

**ADMIN-83** (AGREED) - The kroma.tv relay carries what the server wrote; it writes nothing
of its own. It sees the destination address and the message, never the code, never the
password, and cannot reset anything. It holds the published app's mail credential so a
self-hosted server does not have to. It keeps no address and no mail: only counters of how
often a mailbox or a server was written to, which servers were allowed and which mailboxes
opted out of which servers, all under keys that cannot be turned back into an address.

**ADMIN-94** (AGREED) - A server speaks to the relay under an identity of its own: a key it
mints once and registers with its public address. A public address must answer the relay's
challenge with that key before the relay carries anything for it; a private address needs no
proof, since nobody can be lured to it. Every request is signed, the server's address comes
from its registration and never from the request, and the relay can shut one server out.

**ADMIN-95** (AGREED) - The relay carries a server's mail only after a person allowed that
server, from a mailbox, having seen the server's host and the public address it called from.
Until then the only message it carries is that question, written by the server to the
owner's own address, whose only link is the relay's own; a mailbox receives at most a few
questions a day and a server may ask only a few times. The click that allows the server is
also the verification of the owner's address (ADMIN-85). Once allowed, the server writes to
any of its members through the relay, as it would over its own mail server, within a daily
budget per server and per mailbox. A reset or verification minted while the server is not
yet allowed is carried by hand, and the member editor says so and where to allow it. Every
link in a carried message leads back to the server, nothing in it may run, submit or embed,
the sender's display name carries the server's real host, and every message carries the
relay's own opt-out link, which closes that mailbox to that server for good; a mailbox that
bounces is closed the same way. The permission dies when the mailbox that gave it opts out,
or when the server's public address changes.

**ADMIN-88** (AGREED) - A user who cannot sign in can ask for a reset from the sign-in
screen, naming their account by email or username. The answer is uniform whether or not the
account exists, so the screen never reveals who is registered, and requests are throttled
per source. The request marks the member for the owner, who mints the reset by hand; minting
clears the mark, and a stale one fades on its own. There is no self-service reset: the code
an owner reads aloud is what keeps a mailbox from being enough.

### Sending an invitation

Status: **SHIPPED**

**ADMIN-183** (SHIPPED) - The server sends an invitation to the one address the owner types,
the way it sends a reset (ADMIN-82): through the operator's mail server or the kroma.tv
relay. The message is written in the language the owner reads KROMA in, carries no code,
and its one link leads to the server's own public address.

**ADMIN-184** (SHIPPED) - The owner learns how the message left, or why it did not and what
to do: allow the server at the relay, choose a way for the server to send mail, or copy the
link. An owner who holds the settings asks for the relay's question from there, and it goes
to their own address (ADMIN-95). A message that could not leave changes nothing: the
invitation works as before.

**ADMIN-185** (SHIPPED) - Under Users, every invitation nobody has redeemed offers to send it,
the new invitation of an account that waits included, with that account's address filled in.

### PIN reset

Status: **AGREED**

**ADMIN-84** (AGREED) - The owner can clear a user's profile PIN. Clearing is the only PIN
verb the owner has: the PIN is a local convenience lock, not the credential, so there is
nothing to rotate and nothing the owner needs to see. Clearing re-locks every remembered
device for that account, so the next switch-in asks for the account's credential rather
than the forgotten PIN.

### Email verification

Status: **AGREED**

**ADMIN-85** (AGREED) - An address on an account is unverified until the mailbox proves
itself. Verification is a single-use, time-limited link sent to the address; opening it
and confirming marks the address verified. Unlike a credential reset there is no
out-of-band code: reaching the mailbox is itself the proof, so the link alone suffices.

**ADMIN-86** (AGREED) - The owner sends a verification from the member editor, with the
same delivery choices as a credential reset: copy the link by hand, the operator's own
mail server, or the kroma.tv relay, which carries it once the owner has allowed this server
there (ADMIN-95) and leaves it to the owner's hands before. The verified state is shown next
to the address, and the email is written in the recipient's language.

**ADMIN-87** (AGREED) - Changing the address clears the verified state: the proof belongs
to the mailbox, not the account. A verification link names the address it was minted for
and verifies nothing once the account's address no longer matches it.

### Lockout recovery

Status: **AGREED**

The owner can lock themselves out: forgotten credential, revoked last session, a botched
change. Because the operator physically owns the machine, recovery lives **on the host, not
on the network**: a local recovery path, runnable by whoever has access to the box the
server runs on, that re-establishes owner access (reset the owner credential, or mint a
one-time recovery entry). It requires host access precisely so that it is not a remote
attack surface, since possession of the machine is the authentication. It never reads existing
credentials, only replaces them, and it is the one and only backdoor. There is no
cloud "forgot password"; a self-hosted server has no vendor to appeal to, so the machine's
owner is the root of trust.

## Jobs

Status: **AGREED**

Background work, meaning scans, metadata refreshes, transcodes and module tasks, is visible, honest
and interruptible. The owner should never wonder whether the server is doing something.

- **Visibility.** Every running and queued job is listed with what it is, what it is working
  on and its progress; scans and refreshes are [`library/`](../library/), module jobs are
  [`modules/`](../modules/). A finished job leaves a short trace (succeeded, failed, or
  cancelled) so a failure is not silent.
- **Cancellation.** Any job the owner started, the owner can cancel. Cancellation is safe:
  a cancelled scan leaves the catalogue consistent with what it had already matched, a
  cancelled transcode discards its partial output, and nothing a cancel touches corrupts
  the library on disk. Scans are read-only ([`library/`](../library/)) and transcodes
  write only to regenerable cache.
- **Scheduling.** The little scheduling that exists is per-source scan cadence
  ([`library/`](../library/)) and the metadata staleness sweep. These have sane defaults
  and rarely need touching. The server also declines to pile work on itself: heavy jobs are
  bounded so a large library does not saturate a NAS, and this bound is chosen, not
  configured.

## Diagnostics

Status: **AGREED**

When something is wrong, the owner needs to see it and hand it to someone who can fix it.

- **Health.** A single view answers "is the server well?": are sources reachable, are
  modules running or crashed ([`modules/`](../modules/)), is there room on disk, is the
  metadata provider reachable. Green is the normal state; anything else names the specific
  thing that is wrong and, where possible, the action that fixes it.
- **Logs.** The server keeps a rolling log the owner can read and export. Routine operation
  logs at a level a human can skim; verbosity is raised only around an active investigation,
  not left high as a standing setting.
- **The bug report.** There is one action, "Export diagnostics", that gathers exactly what
  a maintainer needs and nothing that identifies the person: server and module versions, the
  recent log, the health snapshot, source and job state. It excludes credentials, media
  paths' contents, watch history and anything else personal. What to hand over in a bug
  report is therefore a single click, not a scavenger hunt, and it is safe to attach to a
  public issue.
- **Being counted.** The owner may let this install be counted among the KROMA servers
  running in the world. It is on by default and one switch stops it at once, it sends one
  anonymous payload a day and nothing when off, and it carries no name, no address and
  no title. Two further switches sit under it, for what the server runs
  and for how much of it there is, either droppable while the server still counts itself;
  a block that is off is absent from the payload rather than empty. The payload is printed
  in full in its own job log before it is sent, so the claim is checkable rather than
  trusted. What is in it is [`docs/anonymous-stats.md`](../../anonymous-stats.md).

## Backup and restore

Status: **AGREED**

The guarantee: **a reinstall loses nothing irreplaceable.** The owner should be able to lose
the server entirely, stand up a new one, restore one backup, and be where they were, with the same
accounts, the same history and the same settings, without re-teaching it anything.

What a backup **must** contain, because it cannot be regenerated:

- **Accounts.** Owner and users, their bindings and access ([`accounts/`](../accounts/)).
- **Watch state.** History, resume positions, ratings, and the manual-match bindings the
  library keeps against files ([`library/`](../library/)). This is the irreplaceable heart:
  history that outlives the bytes it describes must outlive the server too.
- **Settings.** Sources, schedules, provider credentials, server identity.
- **Module data.** Each installed module's own persisted state ([`modules/`](../modules/)),
  so a restore brings modules back as they were, not as blank installs.

What a backup **must not** contain, because including it is waste, not safety:

- **Media files.** KROMA never owns the bytes ([`library/`](../library/)); the library is
  the owner's, backed up by the owner however they back up a NAS. A KROMA backup is small.
- **Regenerable caches and artwork.** Fetched metadata, generated images and transcode
  output all rebuild themselves from the sources and providers after a restore. A backup
  that included them would be enormous and no safer.

Restore is the inverse and is the same path lockout recovery can lean on: point a fresh
server at a backup and it becomes the old server, then re-scans sources to rebuild the
caches it deliberately did not carry. The restored server re-matches files to the identities
the backup remembers, so watch history reattaches to media the moment it is scanned back in.

**ADMIN-188** (AGREED) - A restore that is not a reset adds what the backup holds and removes
nothing the server holds. The server keeps its own sources, and gains each source of the
backup that it has neither by its identity nor by its folders (LIB-79).

**ADMIN-189** (AGREED) - A restore that is a reset puts the backup's sources in place of the
server's. Before it runs, it names each source of the server it will remove, and it runs only
once the owner confirms.
### Scheduled backups

Status: **AGREED**

An export the owner runs by hand is no backup on the day nobody remembered to run one.

**ADMIN-195** (AGREED) - The server saves a backup by itself on a schedule once the owner
turns it on, with one switch under Admin beside the export. It is off on a new server.

**ADMIN-196** (AGREED) - Scheduled backups go to a folder the owner chose, or to a
`backups` folder inside the server's data folder until they choose one. A chosen folder
passes the checks the folder picker applies, when the owner chooses it and again before
every backup.

**ADMIN-197** (AGREED) - The folder keeps the newest backups and the server removes the
older ones: seven, saved each night, until the owner changes either. The number is changed
beside the switch, the time where the time of every task is changed. A file the server did
not save is never removed.

**ADMIN-198** (AGREED) - A backup that could not be saved fails its task and tells the
owner, as every failed task does. It is never silent.

A scheduled backup is not encrypted. A password the server kept to encrypt it would sit
beside the data it protects. The file is readable by the server's own account alone, and
the owner chooses a folder nobody else reads.

## Updates

Status: **AGREED**

**ADMIN-89** (AGREED) - A server learns it is out of date by checking for a newer release and
saying so, quietly, in Admin. Checking alone never grants permission to install.
The default is a passive notice and a manual update confirmation. The owner may
explicitly enable automatic installation when idle for the chosen Stable/Canary
channel. The Synology package is the exception: it installs updates by itself
when idle until the owner turns that off. Until the owner chooses a channel, the
server follows the channel its running build was published on. Playing and paused sessions defer automatic installation; the host
rechecks playback immediately before replacing the service. Every installation
saves a portable backup and exposes its progress in Admin. An automatic failure
requires a manual retry rather than an unattended retry loop.

The risk an update carries, and how KROMA bounds it:

- **ADMIN-90** (AGREED) - A server update migrates the persistent store forward
  automatically, and a backup is the safety net: the owner is nudged to have a current backup
  before one, and a failed migration leaves the previous version restorable rather than a
  half-migrated store.
- **ADMIN-91** (AGREED) - Module updates are independent of the server and carry their own
  compatibility promise ([`modules/`](../modules/)). A module update never requires a server
  update, and a server update never silently updates modules.
- **ADMIN-92** (AGREED) - Active playback neither blocks an update nor is stopped by one
  being available. Because a server update means a restart, the owner is told an update will
  interrupt streams and chooses the moment. Updates are the one deliberate exception to the
  live-change guarantee below.

**ADMIN-93** (AGREED) - The rule above is identical on every host. Only the delivery vehicle
varies, a NAS package or a desktop auto-updater or a container image, and which vehicle a
surface uses is [`surfaces/`](../surfaces/)'s (SURF-34 to SURF-39).

The alternative was to let each host's packaging carry its own update policy, which is how a
product ends up with a NAS that asks and a container that does not. Passive notice, owner
chooses, backup first, migrate forward or restore: one rule, stated once, and a vehicle is
only a vehicle.

## Changing settings while media plays

Status: **AGREED**

The guarantee: **a settings change never interrupts active playback.** The owner can add a
source, invite a user, kick off a scan, edit a schedule or change the server's display name
while the household is mid-film, and no stream drops. Playback in flight is served from state
already resolved; admin edits change what happens *next*, not what is on screen *now*.

The exceptions are few, honest, and all involve a restart the owner initiates:

- **Server updates** restart the server and therefore interrupt streams, so the owner is
  warned and picks the moment (above).
- **Deploy-time parameters** (bind address, store location) cannot change without a restart,
  which is why they are not runtime settings at all (above).
- **Removing a user or revoking a device** intentionally ends *that* person's sessions
  immediately ([`accounts/`](../accounts/)); it is a security action, not a preference, and
  interrupting the revoked stream is the point. Everyone else plays on.

Everything reachable as an ordinary runtime setting is safe to change at any time, including
while media is playing. If a change is not safe to make live, it is not a runtime setting.

## Not in scope

Status: **AGREED**

- **Roles, sessions, device binding and account deletion** are [`accounts/`](../accounts/).
- **Module lifecycle, the Store and module failure** are [`modules/`](../modules/).
- **Scan and refresh behaviour** is [`library/`](../library/); Admin only starts, shows and
  cancels those jobs.
- **Per-platform packaging and the update delivery vehicle** are [`surfaces/`](../surfaces/).
