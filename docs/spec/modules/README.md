# Modules

Status: **SHIPPED** overall. The module model, the `.kmod` bundle, the Store,
install-by-id and by-upload, checksum verification, dependency resolution and the
compatibility gate are all released. The trust posture, the abandonment story and
containment are decided but not yet built, and say so. Every section carries a status; the
file-level label is the floor.

**MOD-1** (SHIPPED) - The base build ships **zero modules**. Everything past playback and
catalogue, meaning downloads, indexers, acquisition, VPN, transcription, embeddings, network
discovery and remote access, arrives as an installable `.kmod` whose backend runs *isolated
from the server*, and every module is therefore uninstallable from Admin. Each backend is a
WebAssembly component the server runs, contained as [MOD-83](#containment) states.

That is the load-bearing decision of this domain, chosen for three reasons:

- **Isolation.** A module that crashes, hangs or is incompatible takes down *itself*. The
  server keeps serving, and every other module keeps running.
- **Containment that holds on every platform.** A module may be written by someone the
  operator does not know, so it must reach only what it declared. Operating system
  sandboxes differ on every platform the server runs on, and some have none. The server
  hosts the module itself instead, and links in nothing but what the module declared.
- **Runtime installability.** A capability is added or removed on a running server
  without rebuilding or replacing the server binary. The base build never grows.

Mechanics, meaning how a module is run, supervised and reverse-proxied, live in
[`../modules-as-kmod.md`](../../modules-as-kmod.md); registry wiring lives in
[`../module-registries.md`](../../module-registries.md). This file states the product rules.

## What a module is, and the boundary it may not cross

Status: **SHIPPED**

**MOD-2** (SHIPPED) - A module is a self-contained capability with a reverse-DNS id
(`tv.kroma.torrents`). It brings its own backend, its own data, its own settings and,
optionally, its own admin UI.

**MOD-3** (SHIPPED) - Within its own component a module has wide latitude: it registers
services, schedules jobs, and serves HTTP the server reverse-proxies under its own id.

**MOD-4** (SHIPPED) - A database is a **declared capability**, not something every module
gets. A module that declares no storage gets none. A module that declares storage gets its own
file, plus whatever slice of the core data it named, and no more than that slice.

What a module may **not** do:

- **MOD-5** (SHIPPED) - It may not reach into the server's process or another module's
  process. Every cross-boundary call is an explicit, typed request over the local callback API
  or a named port, never a direct function call into core internals. The boundary is a wire,
  not a linker symbol.
- **MOD-6** (SHIPPED) - It may not replace core. Playback, catalogue, accounts and the
  library's read-and-observe contract are the server's; a module extends the server, it does
  not substitute for it.
- **MOD-7** (SHIPPED) - It may not claim a first-party module id it does not own.
- **MOD-8** (SHIPPED) - It may not assume it is present. Because any module is uninstallable,
  core never depends on one, so a feature that needs a module is absent, not broken, when the
  module is gone.
- **MOD-51** (SHIPPED) - It may not read or write the server's own credentials. A settings key
  reaches a module only where the server declared that one may have it, so the mail, LLM and
  push credentials, the key that signs a media ticket and the registry list modules are
  installed from are all withheld, and so is any key the server keeps for itself without saying
  who reads it: a read answers the module's own default and a write naming one is refused. A
  credential whose consumer *is* a module stays reachable, because that callback is how it
  reaches the process that uses it.
- **MOD-53** (SHIPPED) - A module reads and writes only the core settings it declared. The
  manifest says which core settings keys the module reads and which it writes, the callback
  answers within that declaration, and a refusal names the key and what to declare and is
  logged. A credential whose consumer *is* a module reaches the module that declared it and no
  other. A module that declares no settings reaches none, and an update that writes a setting
  the installed version did not waits for the operator, like one that asks for a wider
  permission.

**MOD-9** (SHIPPED) - A module *may* depend on another module, hard or optional, and that
dependency is declared, resolved and enforced rather than discovered at runtime.

## The `.kmod` bundle

Status: **SHIPPED**

**MOD-10** (SHIPPED) - A module ships as a single `.kmod` file: a manifest, the backend as
a WebAssembly component, an icon and the module's own frontend, packed together. At product level the
manifest is the contract.

The manifest declares:

- **MOD-11** (SHIPPED) - **Identity and version.** The reverse-DNS id and a hand-set version.
  The version is the source of truth for whether an update exists.
- **MOD-12** (SHIPPED) - The release process refuses to publish changed bytes under an
  unchanged version, so "there is a newer version" always means there is genuinely newer code,
  never a silent re-issue.
- **MOD-13** (SHIPPED) - **`minServer`, the compatibility floor.** The minimum server version
  the module needs, as a bare version or a range. It is half of the compatibility contract:
  the module interface (MOD-92) is the other half.
- **MOD-94** (SHIPPED) - The release process refuses to publish a module whose `minServer`
  names a server newer than the release being prepared, because no server could run it. A
  canary build is a prerelease of the release being prepared, not a later one.
- **MOD-14** (SHIPPED) - **Dependencies.** Hard ones that must be installed alongside it, and
  optional ones offered but not required.
- **MOD-15** (SHIPPED) - **No target.** The backend is a WebAssembly component, so one bundle
  per version runs on every platform the server runs on, and so does a library-only module, a
  manifest and frontend with no backend.

**MOD-16** (SHIPPED) - The server checks the bytes it downloads against a published SHA-256
and refuses a bundle whose checksum does not match or that publishes none.

**MOD-17** (SHIPPED) - Integrity is not safety: a matching checksum proves the bytes are the
ones the registry named, not that they are trustworthy.

## Installation

Status: **SHIPPED**

Two paths, one outcome: the module is unpacked under the server's data directory and
started:

- **MOD-18** (SHIPPED) - **From the Store**, by id. The server resolves hard dependencies
  automatically, offers optional ones and capability providers, so a module that needs a
  download engine is offered the engines the catalogue advertises, verifies every download's
  checksum, and enforces `minServer` before it installs anything.
- **MOD-19** (SHIPPED) - **By upload**, handing the server a `.kmod` by hand: same unpack,
  same spawn, same `minServer` gate. This is for an air-gapped server, a private build, or a
  module on no registry.

**MOD-20** (SHIPPED) - Both are admin actions on the [`admin/`](../admin/) surface.

## The Store

Status: **SHIPPED**

**MOD-21** (SHIPPED) - The Store (Admin → Modules) is the in-app browser over the configured
registries, and shows the union of every registry's catalogue.

**MOD-22** (SHIPPED) - The official registry is pinned first and cannot be removed; operators
may add their own.

**MOD-23** (SHIPPED) - For each module the Store shows **this server's verdict**, not just the
catalogue entry: whether it publishes a build this server runs, the installed version and whether
an update exists, and whether the module is compatible with this server and, if not, the
reason. A `minServer` the server does not satisfy is named, never hidden.

That verdict is the point: a person decides to install or update against what *their* server
will actually do, before committing. Registry precedence, https requirements, shadowing of
duplicate ids and the empty-catalogue-is-a-failure rule are specified in
[`../module-registries.md`](../../module-registries.md).

**MOD-108** (SHIPPED) - A module names and describes itself, and says in one sentence what it
does for a household, in English and in each other language it chooses to speak. The Store and
the guided setup show those words in the reader's language, and in English where the module
gives none. A module that gives no sentence still installs and runs.

**MOD-141** (SHIPPED) - A module's page in the Store names its author and its licence, and leads
to its source code, its site and its bug reports. What a module does not declare is left out of
the page.

**MOD-142** (SHIPPED) - The Store groups the modules by what they are for. A module says which
group it belongs to, and one that says nothing is shown among the others.

**MOD-143** (SHIPPED) - An admin sees what the server can do now and which module it owes it to,
and what a module would add, with that module's install beside it.

**MOD-144** (SHIPPED) - A source of modules is read before it is added, and a `.kmod` before it is
installed: the admin sees the modules a registry offers, and the name, the version and the
access a file asks for, before accepting either.

**MOD-145** (SHIPPED) - A module says what changed for the people who use it, one sentence a day
and in each language it speaks. Its page in the Store shows the newest first, and a waiting
update shows the newest one the installed version does not tell of.

**MOD-146** (SHIPPED) - A module shows pictures of its pages, in each language it speaks. Its page
in the Store shows them in a row and opens each one large. The host that keeps them does not learn
who opened the page.

### The newest version that runs here

Status: **SHIPPED**, from [RFC 627](../../rfcs/627-version-compatibility.md).

A module's newest version can need a newer server than the one asking. Older versions of
the same module often ran on that server, and the Store should still offer them.

**MOD-85** (SHIPPED) - The official registry describes every version of a module it has
published, not only the newest: the server it needs, what it depends on and the permissions it
asks for.

**MOD-86** (SHIPPED) - The Store never offers a version whose registry does not describe what
it needs. Unknown compatibility counts as incompatible.

**MOD-87** (SHIPPED) - When a module's newest version does not run on this server, the Store
picks the newest version that does. It considers a prerelease only when the newest version is
one.

**MOD-88** (SHIPPED) - The Store shows the version it would install and, beside it, the newest
version with what that one needs.

**MOD-89** (SHIPPED) - Installing, updating, updating everything and automatic updates all take
the version MOD-87 picked, so none of them offers a version this server would refuse.

**MOD-90** (SHIPPED) - The Store never downgrades an installed module unless the operator asks.
An installed version newer than any that runs here is flagged under MOD-44 to MOD-46.

**MOD-91** (SHIPPED) - Each dependency resolves to its own newest version that runs here. A
dependant whose range that version misses is refused, naming both.

**MOD-147** (SHIPPED) - A module's page lists every version its registry describes, with its
date. The operator can install any that runs here. For each of the others, the page says what
keeps it out.

**MOD-148** (SHIPPED) - A module the operator put at an earlier version stays there. No update
replaces it until the operator allows updates again or installs the newest version, and its page
names the version that waits.

**MOD-149** (SHIPPED) - An earlier version never opens data a later one converted. The operator is
asked first. Then the copy kept before that conversion comes back, or the module starts with no
data. The newer data is set aside, not deleted.

## Trust

Status: **AGREED**

**The registry is the trust boundary, not the module.** A module is code the server runs with
the reach its manifest declares, and nothing KROMA can check about the bytes makes that safe. So the one place
consent is asked is where a source of modules is added, and it is asked in those terms.

- **MOD-24** (AGREED) - **First-party is trusted by default.** The official registry is
  pinned, first-party and curated, and a module from it installs without a trust prompt.
- **MOD-25** (AGREED) - **A third-party registry is an explicit operator opt-in.** Adding one
  is admin-only and is *not* a trust grant to its modules; it only makes them visible.
- **MOD-26** (AGREED) - The operator is told, in plain terms, that a module is code the server
  will run with what its manifest declares, so adding a registry they do not control is
  trusting its operator with that reach on the host.
- **MOD-27** (AGREED) - **Checksums guarantee integrity, never safety**, and the server says so
  where it matters: on the add-registry flow and on installing a non-first-party module.

**MOD-48** (AGREED) - The Store names the registry every module came from, on the listing and
on the module's own page, so an operator can always see whose code they are about to run.

**MOD-49** (AGREED) - Installing from a registry the operator added is gated once, per
registry, on an explicit acknowledgement that its modules run on this host with what they declare. The
acknowledgement is recorded; it is not asked again per module.

**KROMA does not sign modules, and the official catalogue has no curated-versus-community
tier.** Both were candidates and both are declined. A signature proves a publisher is the same
publisher as last time, which the registry already establishes, and it does not make a module
safe: a signed malicious module is malicious. Paying for key management, a signing service and
a barrier to every third-party author, to buy continuity the registry already gives, is the
wrong trade for a product where the operator owns the machine and installs by choice. A
curated tier is worse than nothing, because it puts KROMA's name on a safety claim about code
KROMA did not write.

The line the person is shown stays what it always was: *the server verifies this is the file
the registry published; it does not vouch for what the file does.* That sentence is now the
whole policy rather than a placeholder for one.

## Lifecycle

Status: **SHIPPED**

Four actions, and what each does to the module's data:

- **MOD-28** (SHIPPED) - **Enable.** The server starts the module, and its routes, jobs and UI
  become live. Enabled is the state that survives a reboot: enabled modules are started again
  at boot.
- **MOD-29** (SHIPPED) - **Disable.** The module is stopped, and its **data is kept
  untouched**, so enabling again resumes where it left off. Disable is the
  reversible off switch.
- **MOD-30** (SHIPPED) - **Update.** A newer version replaces the bundle and the module is
  started again. The module's migrations carry its data forward, and settings and stored state
  persist across the update.
- **MOD-31** (SHIPPED) - `minServer` is re-checked on update, so an update that outgrows the
  server is refused with a reason rather than installed into a crash.
- **MOD-32** (SHIPPED) - **Uninstall.** The module is removed entirely. It is the one
  destructive action, the deliberate way to remove a module *and* its data, and it is presented
  as such.
- **MOD-33** (SHIPPED) - The server refuses to uninstall a module another enabled module still
  depends on, and names the dependant.
- **MOD-52** (SHIPPED) - The server refuses to **update** a module past the range an enabled
  dependant declares, and names the dependant. A dependency's range is enforced in both
  directions or in neither: enforcing it only when the dependant installs lets a peer walk away
  from it, and the dependant is then the one that cannot update.

**MOD-34** (SHIPPED) - Uninstalling a module never touches media on disk. A downloads module
leaves the files it fetched exactly where they are, and the library keeps observing them
([`library/`](../library/)).

## Failure and isolation

Status: **SHIPPED**

This is the guarantee the whole architecture exists to make:

- **MOD-35** (SHIPPED) - **A crashed module cannot take down the server.** A module runs in
  WebAssembly instances of its own. If a call traps or runs past its limits, that instance is
  dropped, the server stays up, every other module stays up, and the request gets a clear
  error instead of a hung server.
- **MOD-36** (SHIPPED) - **An incompatible module never runs by accident.** `minServer` is
  enforced at install *and* again at spawn, so a stale bundle that no longer fits the server
  fails to start with a named reason rather than emitting confusing runtime errors downstream.
- **MOD-37** (SHIPPED) - **Failure is visible, not silent.** A module that will not start or
  has crashed surfaces on the Admin Modules surface with its state and its reason
  ([`admin/`](../admin/)).

## Containment

Status: **AGREED**

[RFC 480](../../rfcs/480-network-firewall.md) decided how a module is contained: each
module becomes a WebAssembly component the server runs. None of it is released yet.

**MOD-83** (AGREED) - A module runs inside the server and can call nothing but what the
server provides for what its manifest declares. It has no file, environment variable or
process of its own, and no socket but those MOD-110 allows, on any platform the server runs
on.

Work that needs the operating system, such as ffmpeg, inference, a VPN tunnel or LAN
discovery, becomes a capability the server provides, never code inside the module.

**MOD-84** (AGREED) - A module that ships as a native program is refused at install and never
started, and its log says why.

**MOD-110** (AGREED) - A module opens a socket of its own only for a transport (TCP or UDP)
that one of its declared connections names, and only to the addresses and ports that
declaration covers. On the local network that is the networks the server sits on, their
broadcast addresses and the multicast that stays on the link. On the internet it is public
addresses alone. Every other module opens none.

**MOD-111** (AGREED) - A socket a module opens obeys the operator's network rules: one they
block, or send through a VPN, is refused, since a module's own socket cannot be carried
through one. The server's own listeners are never reachable this way. Each socket a module
opens, and each it was refused, is in its network journal, under the purpose of the
declaration that covers it.

## The compatibility promise

Status: **SHIPPED**.

**MOD-38** (SHIPPED) - The server is forward-compatible with older modules. A module declares
the oldest server it can run against, and nothing below that floor is ever allowed to run.

**MOD-39** (SHIPPED) - A module installed today keeps working as the server is updated,
because the server does not retroactively break the boundary its modules were built against.

**MOD-40** (SHIPPED) - A *newer* module may raise its `minServer`, and the Store says so
before it is installed. The floor is checked at install and at every spawn, so a mismatch is a
clear, upfront refusal, never a half-running module.

**MOD-92** (SHIPPED) - A module is checked against the module interface the server implements,
at install and at every start. A module built against an interface version this server does
not implement is refused by name, even when its `minServer` is met
([RFC 627](../../rfcs/627-version-compatibility.md)).

**MOD-93** (SHIPPED) - `minServer` is the floor for a server capability the module needs. It is
no longer the whole compatibility contract.

**MOD-107** (SHIPPED) - A module that reaches the core database is checked against the core
database the server carries, at install, at every start and in the Store, and its author
declares nothing for it. A module that needs a newer core database than the server's is refused
naming both versions, and the Store offers the newest version that runs instead. A module built
before the server changed a table it reaches, in a way it would read wrongly, is refused naming
the table.

## Module UI

Status: **SHIPPED**

**MOD-41** (SHIPPED) - A module **may** ship UI, and the position is deliberate: a module's
frontend mounts **inside Admin**, under that module's own section, as pages, navigation and
settings for the capability it provides.

- **MOD-42** (AGREED) - A module renders **its own admin surface**: configuration, status and
  controls for what it does. It does not reskin core, inject into another module's surface, or
  take over the end-user playback experience.
- **MOD-43** (SHIPPED) - A module's UI is served through the same reverse proxy as its backend
  and lives and dies with the module: install adds the section, uninstall removes it, disable
  hides it.

This keeps a capability's controls next to the capability, while keeping the player and the
catalogue the server's alone.

## When a module stops being maintained

Status: **AGREED**

**Abandonment is inferred, never declared.** The person must never be left guessing, and their
data must never be at risk:

- **MOD-44** (AGREED) - **The compatibility gate is the early warning.** As the server moves
  forward, an unmaintained module eventually fails its `minServer` against a newer server it
  was never updated for, and that mismatch is surfaced by name on the Modules surface as an
  **incompatible or unmaintained** state rather than a silent failure to spawn.
- **MOD-45** (AGREED) - **Data is retained.** An incompatible or abandoned module is not
  auto-removed. It is stopped and flagged and its data kept, so a later fixed build, a
  downgrade or a fork can pick it back up. Only an explicit uninstall discards module data.
- **MOD-46** (AGREED) - **The signal is honest.** The person is told the module has not kept
  pace with the server and is not running, is pointed at its registry entry and version
  history, and keeps every option: leave it disabled, replace it, or uninstall it
  deliberately.

**MOD-50** (SHIPPED) - A module that has disappeared from every configured registry is flagged
the same way a module that fails its floor is, and for the same reason: it is a signal the
server can read without anyone's cooperation.

**A registry carries no publisher-set deprecation flag.** It was the other candidate and it is
declined, because a flag has to be set at exactly the moment the publisher has stopped caring.
A signal that only conscientious publishers raise does not cover the case it exists for, and
shipping it would let an unflagged abandoned module read as maintained. The compatibility gate
and a vanished catalogue entry both fire on their own, so those are the two signals, and both
are honest about being inferences rather than announcements.

## The first-party set, and why each is a module

Status: **SHIPPED**

**MOD-47** (SHIPPED) - Every capability below could have been core and is a module instead,
for the same three reasons the base build ships empty, meaning isolation, containment and
runtime installability, plus one product reason: a server that only ever plays
a curated library has no need to carry any of it.

- **Downloads and acquisition** (`tv.kroma.torrents`, `tv.kroma.acquisition`,
  `tv.kroma.indexer`, `tv.kroma.torznab`, `tv.kroma.vpn`, and the download engines
  `tv.kroma.engine.qbittorrent` / `tv.kroma.engine.transmission` for BitTorrent and
  `tv.kroma.engine.sabnzbd` / `tv.kroma.engine.nzbget` for Usenet). Getting bytes onto disk
  is out of scope for the library, which only *observes* what appears, [`library/`](../library/).
  This stack carries the heaviest and most legally sensitive native code in the product; it
  is exactly what should be optional, isolated and removable.
- **Transcription** (`tv.kroma.whisper`). A speech-to-text ML runtime, a large dependency
  most servers will never enable.
- **Semantic search** (`tv.kroma.vector`). Vector embeddings and search, again an ML stack,
  and a feature a plain catalogue does not need.
- **Network discovery** (`tv.kroma.mdns`). Advertising the server on the LAN for pairing,
  [`discovery/`](../discovery/), a capability an operator may deliberately not want
  running, so it is opt-in.
- **Remote access** (`tv.kroma.remote`). Reaching the server from outside the LAN, a
  security-relevant surface that should be an explicit, removable choice, not always-on.
- **Roku** (`tv.kroma.roku`). A Roku runs no shared client code, so its channel is a second
  UI written in BrightScript, sideloaded through the box's developer installer. A shell that
  only some homes own, with a sideload flow the console has no other reason to carry.
- **Lights** (`tv.kroma.lights`). Telling a house's automation what plays on each television,
  room by room: Home Assistant, webhooks and the lights of a Hue bridge, MQTT next. Most homes
  have no automation to tell, and the module reaches addresses on the house's network that only
  the operator names or pairs.
- **Cleanup** (`tv.kroma.cleanup`). Removing what everyone has watched, once an admin confirms,
  [`cleanup.md`](cleanup.md). It deletes from a library, which the library itself never does, so
  a server carries it only when its owner asked for it.
- **Scene parsing** (`tv.kroma.scene`). A shared library the acquisition and downloads
  modules link, rather than a module of its own, because it sits on a hot path that must
  not become a network hop.

## Importers

Status: **AGREED**, from [RFC 719](../../rfcs/719-guided-setup-and-import.md).

Bringing a household over from another media server is [`admin/import.md`](../admin/import.md).
The part that speaks to the other server is a module, because an owner runs it once and the
other server changes on its own schedule.

**MOD-103** (AGREED) - Each importer is a module, one per kind of server, and a server that
never imports carries none. The guided setup and the admin console install the one the owner
chose from the official registry.

**MOD-109** (AGREED) - Before an importer installs, the owner sees what it will be able to do,
on the screen the Store shows before any install. Nothing is fetched until the owner accepts,
and the install is held to what that screen showed.

**MOD-104** (AGREED) - The servers KROMA can import from are the importers the official
registry lists. A new importer appears in the choice without a server release.

**MOD-105** (AGREED) - An importer reads the other server and describes what it found. The
core decides what becomes of it and does every write. An importer has no access to accounts,
invitations, visibility, watch state or watch history.

**MOD-106** (AGREED) - The sign-in to the other server is the importer's to keep, among its
own data. The core never holds it, and removing the importer removes it.

## Not in scope

Status: **AGREED**

- **Getting bytes onto disk** as a library concern, covering matching, scanning and deletions, is
  [`library/`](../library/). The library observes; modules acquire.
- **How acquisition judges a release** against what a title wants and holds is
  [`acquisition.md`](acquisition.md).
- **Removing what people have watched**, to free space, is [`cleanup.md`](cleanup.md).
- **Running the server**, meaning installing, enabling and diagnosing modules from the
  admin surface, is [`admin/`](../admin/).
- **Registry wiring and precedence**, covering official-vs-added, shadowing, https and
  autodiscovery, is [`../module-registries.md`](../../module-registries.md).
- **How a module is built, packed, run and released** is
  [`../modules-as-kmod.md`](../../modules-as-kmod.md).
