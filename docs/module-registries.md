# Module registries

A **registry** is any static host serving a small set of JSON documents plus the
`.kmod` files they point at. No server logic is required, which is what makes a
registry universally hostable. The Store (Admin → Modules) reads every
configured registry and shows the union.

The wire format is [RFC 110](#the-wire-format-rfc-110), and it is the only one
read. The older catalogs (schema 2's `{ "modules": [...] }`, schema 1's flat
`url`/`size`/`sha256`) are not: their fields moved, and a moved field parses as
**absent** rather than as an error, so accepting them would list modules whose
dependencies and checksums had quietly gone missing. A registry serving one gets
a clear refusal instead.

## The list

| | |
|---|---|
| **Official** | Pinned first, cannot be removed or disabled. Points at `https://modules.kroma.tv/modules.json`, the first-party registry worker (`apps/modules`), which serves the merged `modules.json` this project's module release train publishes, with edge caching and a stale fallback. The URL is editable (`moduleRegistryUrl`) so it can be aimed at a mirror or a private build. |
| **Community** | Pinned second, off until the operator turns it on (`moduleCommunityRegistry`). Points at `https://modules.kroma.tv/community/registry.json`, the registries listed on modules.kroma.tv gathered into one (see below). Its modules are not official: they never reach the core tables that hold accounts and credentials. |
| **Added** | Any number of operator-added registries (`moduleRegistries`), each with a name, an https URL, an enabled flag and, when every module it served as it was added carried the same signature, that key (`signer`). The URL is a registry's own or a [Git repository's](#a-git-repository-as-a-registry). |

**Official always wins.** When two registries publish the same module id, the
higher-precedence one supplies it and the other's copy is hidden, reported per
registry as `shadowed`. Precedence is official first, then community, then the
configured order.
A third-party registry therefore cannot take over an official module id, not
even by publishing a higher version.

**A module updates on its own only from the catalog it came from.** Its
`origin.json` records the address of the catalog that listed it (`registry`).
The boot auto-update and **Update all** take a version only from that catalog,
or from the official one for a module the official registry shipped, whatever
its address. A newer version that another registry lists, and any update to a
module that came from an upload or a URL, waits for the operator: the Store
offers it for review, the install plan says the installed copy came from
elsewhere, and accepting it records the new source. A module installed before the record held the catalog waits once.
**Reinstall** refuses a catalog the module did not come from.

**The Store is drawn from what each registry said last**, and any registry read
more than 15 seconds ago is read again behind the page. When that changes the
list, the server sends `store.updated` and open consoles reload it. An install,
an update and the install plan never use that older read: they wait for the
registry.

Modules that start programs (`permissions.run`) are updated before the others.
An update restarts them, and at boot that costs least in the first seconds.

## What adding a registry does and does not grant

Adding a registry only makes its modules **appear in the list**. It is not a
trust grant. Every install still goes through the same gate:

- an added registry's catalog URL must be **https**: the catalog is what names
  the artifact URL *and* the checksum to check it against, so fetching it over
  cleartext would hand a MITM both halves and make the verification worthless.
  (The official slot still accepts any scheme: it is one deliberate override and
  predates the list.)
- the artifact URL must be **https**,
- the registry must publish an **`integrity`**, and the downloaded bytes must
  match it; a module with no checksum is refused,
- the bundle's manifest declares `schemaVersion` 3, the one this server speaks;
  anything else is refused at install **and** at spawn, because a bundle built
  against an older manifest contract loses fields silently rather than loudly,
- the bundle carries a `module.wasm` and no native `module` binary, whatever
  registry it came from and for an upload too,
- the module's `engines` are enforced at install **and** at spawn, and an engine
  the server cannot check is refused rather than ignored,
- a module with a core grant carries `engines.core`, the oldest core schema it
  runs on. One that needs a newer schema than the server's is refused, and so is
  one built before the server changed a table it reaches in a way it would read
  wrongly, by table,
- the component imports a version of the `kroma:module` interface this server
  implements, read from the component's own bytes at install **and** at spawn,
  so a module built against another interface is refused by name whatever its
  manifest says,
- the catalog fetch is bounded by a timeout and a size cap, and an entry's
  `icon` is only accepted as a small inline `data:` image. Its `screenshots` are
  fetched by the server and never by a client.

That said, a module is **code the server runs**. As a WebAssembly component it
reaches only what its manifest declares and the operator accepted at install, and
a module from an added registry starts no program. What it declares can still be
a lot, such as the network or the media folders, so the list is admin-only
(`settings.manage`).

One unreachable registry does not blank the Store: its failure is reported on
its own row and the others still contribute.

A proxying registry that degrades to an **empty catalog carrying an `error`
field** (the first-party worker does this when its upstream is down) counts as
a fetch failure, not as "this registry offers nothing": otherwise an official
outage would let a lower-priority registry claim first-party ids.

## A Git repository as a registry

A registry's address may be the page of a Git repository, such as
`https://github.com/acme/notes`. The server reads the registry documents from
the repository itself, so nothing is hosted beside it:

| Address | Read from |
|---|---|
| `github.com/{owner}/{repo}` | `raw.githubusercontent.com/{owner}/{repo}/{branch}/registry.json` |
| `gitlab.com/{group}/…/{repo}` | `gitlab.com/…/-/raw/{branch}/registry.json` |
| `codeberg.org` and `gitea.com` `/{owner}/{repo}` | `…/raw/branch/{branch}/registry.json` |
| `bitbucket.org/{owner}/{repo}` | `…/raw/{branch}/registry.json` |
| `https://{any host}/…/{repo}.git` | as GitLab, then as Gitea or Forgejo |

`{branch}` is `kroma-registry`, else `gh-pages`, else `HEAD`, the default
branch: the first one that holds a `registry.json` with an `apiVersion` is the
registry, and its `index.json` and `m/{id}.json` are read beside it. Any page
of the repository names it, so `…/tree/main` and `…/releases` work, and the
server keeps the repository's own address. An address that ends in `.json`, or
that already goes through `raw`, is read as it is. The repository must be
public.

An address on another host with no `.git` is read as an ordinary registry
first. When that fails, the preview tries it again as a clone address, and
keeps the one that answered.

**A repository offers signed modules only.** Whoever can push to a repository
can change its documents and its bundles together, so a checksum alone proves
nothing about who made them. A module of a repository that carries no
[signature](#signed-artifacts), or one that does not hold, is listed with the
reason and never installed.

When every module of a registry carries the same key as it is added, whether a
repository or not, the console shows that key whole, to compare with the one
the author publishes, and keeps it with the registry. From then on the server
takes nothing from that registry that another key signed, a module it never
installed included. An author who changed keys is followed by removing the
registry and adding it again.

## Site URLs and autodiscovery

A registry URL may point at the registry's **website** instead of the raw JSON.
When the fetched body isn't JSON, the server looks for an RSS-style
autodiscovery tag in the page and follows it:

```html
<link rel="kroma-modules" href="/registry.json">
```

The discovered link must be https (or stay on the exact origin the operator
typed), and the second fetch is bounded exactly like the first. So
`https://modules.kroma.tv` works as a registry URL while people clicking the
same link get a browsable page. A static host can offer the same by serving an
`index.html` with that one tag beside its `registry.json`. The bare origin also
answers the descriptor directly to anything that did not ask for HTML, so a
client that pastes the origin never needs the tag at all.

## The wire format (RFC 110)

Three documents, all plain `GET`s, all sha256-verifiable end to end — plus the
schemas that describe them.

| Path | What it is |
|---|---|
| `/registry.json` | The descriptor: `apiVersion`, a display `name`, the registry's own `url`, the module ids it serves, and `setup`, the ids a server's guided setup offers, in order. |
| `/index.json` | One record per module, carrying the version a bare install resolves to. Everything the Store needs to render a listing and judge compatibility, in ONE request. |
| `/m/{id}.json` | One module's full record: every version the registry serves, and the named channels (`distTags`) pointing into them. |
| `/schemas/{version}/{name}.json` | The JSON Schema for `manifest`, `registry`, `index` or `module`. `/schemas/{name}.json` is the unversioned alias. |

Point a registry entry at the registry's **root** — the descriptor lives at the
well-known `/registry.json` beneath it — and the server follows it to the
`index.json` **beside it**, resolved against the URL it actually fetched, never
the `url` the descriptor declares about itself, so a registry cannot redirect a
client somewhere else by lying about where it lives. A document declaring an
`apiVersion` this server does not know is refused rather than half-read.

The schemas are **derived** from the same definitions the reference registry
emits and parses with, so the published spec cannot drift from the running code.
They are versioned and pinned, in the shape Biome and json-schema.org use: a
later contract is a new document beside the old one, never an edit to the URL
someone already pinned. A `module.json` points at its own with

```json
{ "$schema": "https://modules.kroma.tv/schemas/3/manifest.json" }
```

which is what gives an editor completion and inline docs while authoring one.

Every artifact carries a mandatory `integrity` in Subresource-Integrity form
(`sha256-<base64>`). This is the non-negotiable that makes a third-party
registry safe: a compromised host cannot serve tampered bytes undetected.
`contentHash` is the publisher's "did the bundle actually change?" key over the
uncompressed tar — not something an installer verifies.

```json
{
  "schemaVersion": 3,
  "id": "tv.kroma.notes",
  "name": "Notes",
  "version": "0.2.0",
  "description": "…",
  "tagline": "One sentence on what it does for a household.",
  "translations": { "fr": { "name": "…", "description": "…", "tagline": "…" } },
  "news": { "2026-12-26": "One sentence on what changed that day." },
  "screenshots": ["https://example.org/notes/list.webp"],
  "author": "…", "homepage": "https://…", "license": "AGPL-3.0-or-later",
  "repository": "https://github.com/…", "category": "library",
  "keywords": ["notes"], "tags": ["download-client"],
  "engines": { "server": ">=0.1.4" },
  "library": false,
  "dependencies": { "tv.kroma.torrents": "^0.1.0" },
  "optionalDependencies": { "tv.kroma.vpn": "^0.1.0" },
  "provides": [{ "kind": "download-client", "id": "notes" }],
  "requires": [{ "kind": "indexer-engine" }],
  "artifacts": [
    {
      "url": "https://example.org/tv.kroma.notes.kmod",
      "size": 8123456,
      "integrity": "sha256-…",
      "contentHash": "sha256-…"
    }
  ]
}
```

`name`, `description`, `tagline` and `translations` are copied from the
manifest, so the Store and the guided setup can show a module in the reader's
language before it is installed. A server keeps a language tag of the form `fr`
or `pt-BR` and a word of at most 1,000 characters, and reads anything else as
not said.

`news`, in the row and in each language of `translations`, is copied too. A
server keeps the ten newest days, each with a sentence of at most 300
characters.

`screenshots`, in the row and in each language of `translations`, is copied too:
at most eight https addresses of at most 500 characters. A server never hands
them to a client. It gives a path of its own, `/api/images/module/…`, signed so
only a picture a registry named can be asked for, then fetches the picture from
a public host over https, with no redirect, and serves it when its first bytes
are those of a PNG, a JPEG or a WebP of at most 4 MB.

`author`, `license`, `repository`, `homepage` and `category` are copied too.
The Store links to `repository` and `homepage`, so a server keeps only an https
address there, and a text of at most 200 characters elsewhere. A client puts a
module whose `category` it does not know with the ones that name none.

A server reads `setup` from its official registry alone. It offers the ids that
registry serves itself, in its order, and an added registry's `setup` offers
nothing. The first-party list is `SETUP_OFFER` in
`apps/modules/src/lib/setup-offer.ts`, so a module joins or leaves the setup with
a deploy of the registry and no server release.

`tags` defaults to the local half of every point the module contributes, so a
store can filter by `client` or `engine` without hand-authored tags. `schemaVersion` is the
manifest contract the bundle was built against, copied out of its `module.json`;
a module declaring another one is listed with the reason and never offered.

Artifact URLs are absolute, so the metadata and the bytes may live on different
hosts. `@kromatv/registry` is the contract in code: the zod schemas,
the document builders, and a typed client (`descriptor`, `index`, `module`,
`search`, `resolve`) that any conforming registry answers.

### Signed artifacts

An artifact may also carry its author's signature:

```json
"signature": { "publicKey": "ed25519-<base64 of the 32-byte key>", "value": "<base64 of the 64-byte signature>" }
```

It is an Ed25519 signature, with no prehash, over the UTF-8 bytes of four lines
joined by `\n` with no final newline: `kroma-module-signature/1`, the module id,
the version, and the bundle's sha256 in lowercase hex. Binding the id and the
version means a signature cannot be replayed onto another module or moved to
another version of the same one. `signedMessage` and `verifySignature` in
`@kromatv/registry` build and check it, and `kroma publish` signs every bundle
it releases (see [Publish a module](modules/publishing.md#publish-from-github)).

Integrity says the bytes are the ones the registry described; the signature says
who made them, which matters once the registry itself is not trusted.

A server checks the signature as it reads the registry, over the checksum the
artifact names, and refuses a module whose signature does not hold before it
downloads anything. The bytes it then downloads must have that checksum. It
keeps the key in the module's `origin.json` (`signer`, also on the installed row
the Store returns). From then on that module installs, updates and reinstalls
from a registry only signed by the same key:

| Refusal | When |
|---|---|
| `'{id}' {version} is signed in a way this server cannot read` | the `signature` is there but is not an Ed25519 key and signature |
| `'{id}' {version} is signed, but the signature does not match its bundle` | it does not verify |
| `'{id}' {version} is unsigned, and its registry must offer signed modules only` | an unsigned module of a [Git repository](#a-git-repository-as-a-registry), of a registry added with a key, or of the official one |
| `'{id}' {version} is signed by another key than the one its registry was added with; …` | another key than the registry's |
| `'{id}' {version} is signed by a key that is not KROMA's own` | a module of the official registry signed by [neither of KROMA's keys](#the-key-of-the-official-modules) |
| `'{id}' is pinned to the key that signed it (…), but {version} is unsigned` | an unsigned version of a pinned module |
| `'{id}' is pinned to the key that signed it (…), but {version} is signed by another key (…)` | another key |

Removing the module drops the pin, so installing it again accepts whatever key
signs it then: that is the operator's way to follow an author who changed keys.
An upload or a URL install is the operator's own act; it is held to no pin and
leaves none. A module installed unsigned takes an unsigned update, and is
pinned by the first signed version it installs.

### The key of the official modules

The modules of `modules.kroma.tv` are signed by KROMA itself, every published
version of them. Two keys can sign them:

| Key | Public key | Where the private key is |
|---|---|---|
| in use | `ed25519-KKj8i90NDydYovdZDn4A1khsK8VizqZE11f5JNg4Mnk=` | the `modules` environment of the repository, which only a run on `main` can read ([CI](ci.md#secrets-only-main-can-read-them)), and a copy the maintainer keeps |
| spare | `ed25519-CiC5YX/4u5OlflZDsO+dXWj3zPMgdBR3+f7RMeKzXXc=` | the maintainer. It signs nothing until the first one is lost or stolen |

An official module signed by any other key is not one of KROMA's, and a server
refuses it. It holds both public keys (`KROMA_KEYS` in `kroma-module-store`) and
takes nothing else from the official registry, as long as that registry is read
from `modules.kroma.tv`: an address of the operator's own is held to no key.
The two keys count as one author, so a module pinned to the first takes a
version signed by the spare.

The versions released before there was a key are signed too, all at once, by a
manual run of `modules.yml` with `sign_published`. That run signs the checksums
the history records, so each one is first compared with the digest GitHub keeps
of the file.

### Where the reference registry gets its modules

Three sources, and the split matters:

- **`/index.json`** is projected from the merged `modules.json` the release train
  publishes to the rolling `modules` tag. That document is the publisher's
  statement of what is *current*.
- **`/m/{id}.json`** additionally lists every version, read from the
  `<id>@<version>` **GitHub Releases themselves**, the ground truth the merged
  catalog is only a current-row projection of. Each asset carries a `digest`
  GitHub computed, which becomes `integrity` directly, so the published
  `.sha256` files never have to be fetched to trust a bundle.
- **`history.json`**, beside `modules.json` on the same release, says what each
  of those versions needs: its `engines`, schema, dependencies and permissions,
  everything `/m/{id}.json` serves for the newest one. Each version it describes
  replaces the bare row the release listing gave. It is what lets a server judge
  an older version without downloading it, and offer it when the newest version
  needs a newer server ([RFC 627](rfcs/627-version-compatibility.md)).

The history is append-only. Every run of the release train folds the catalog it
writes into the history it read (`kroma release --published-history`), and a
version, once in, keeps the record it was first written with. Before that,
`bun run ci modules-history` adds every release the history does not describe
yet, reading the `module.json` its tag packed. The first run builds the history
from every release; a later run finds nothing missing, or restores what was lost.

Its `releasedAt` says when each version was released, by `<id>@<version>`:
`kroma release` dates a version by the run that publishes it. The page of a
module lists its versions from this document alone, so it does not depend on how
many releases GitHub lists at once.

A version neither source describes carries its artifacts and their integrity, but
not what it needs, and a server never offers it.

Each version of `/m/{id}.json` may say `releasedAt`, an ISO 8601 date. The
reference registry takes it from that history, and `kroma publish` writes the
day it adds a version to a registry. A version with no date is listed without
one.

### Every version stays installable

The page of a module, in the store, lists every version of its record that a
server can judge, newest first, and says for each one this server refuses what
keeps it out. The operator installs any of the others, an older one included.
All the checks above apply to it, and two more: the key that signed the
installed version, and the ranges of the enabled modules that depend on it.

So a registry keeps what it published. A version taken out of `/m/{id}.json`,
or whose bundle no longer downloads, is one nobody can go back to.

The listing is walked at most three pages and cached at the edge for an hour, so
a cold request cannot turn into an unbounded crawl. The history is cached for five
minutes, with a week-old copy to fall back on. Both degrade to "no history"
rather than to an error: history enriches a record, it never gates one.

## Publishing one

`kroma registry` turns a directory of packed `.kmod` files into a
publishable tree: the RFC 110 documents, the schema-2 mirror, and the bundles
they point at.

```bash
kroma build                                              # -> dist/modules/*.kmod
kroma registry --base https://mods.example.com           # -> dist/registry/
kroma registry --from ./bundles --out ./public --base https://mods.example.com
```

`--base` is the URL the files will be served from; it becomes each artifact's
`url` and, since everything lands in one directory, the registry's own root.
`--from` / `--out` take any directory (relative to where you ran it), so this
works on a pile of `.kmod` files outside a KROMA checkout. Upload the output
as-is and point the registry entry at its `registry.json`.

`kroma serve` is the same documents without the disk: it serves a
directory of bundles live on a local port, which is how you check a registry
before hosting one.

**Nothing is authored by hand.** Every field is read out of the bundles: the
manifest comes from `module.json` inside the tar, `size` and `integrity` from the
bytes. There is no metadata file to maintain alongside them and no pipeline to
run — CI here only decides *what* to publish, never what the documents say.

And the record is a cache of the bundle, not a claim above it. At install the
server unpacks the `.kmod` and re-reads its `module.json`: the id must match the
one the registry offered, and `engines` are enforced from the **bundle**. A
registry that understates either to make a module look installable is refused at
unpack time, and a wrong `integrity` fails when the downloaded bytes are hashed.

A version has one artifact, the same bundle on every platform, and it names no
`target`. The server takes the artifact that names none and passes over any that
does, so a module published only as native builds is listed with the reason and
never offered.

Host the documents and the `.kmod` files anywhere that serves them over https
(a branch of a Git repository, GitHub Releases, GitHub Pages, an S3 bucket, a
NAS), then add the URL under Admin → Modules → Registries.

`kroma publish` does all of it on GitHub in one command, from a module's own
repository: it builds the bundle, creates the release `<id>@<version>` and
uploads the `.kmod` to it, commits the documents to the `kroma-registry` branch
with every artifact URL pointing at its release, and prints the address to add,
the repository's own. It reads what the branch already serves first, so a module's
earlier versions stay in its `/m/{id}.json` and a module published from another
folder stays in the index. A version already released with other content is
refused. See [Publish a module](modules/publishing.md#publish-from-github).

A published registry can be listed on modules.kroma.tv by a pull request to
`apps/modules/community.json`
([how](modules/publishing.md#list-it-on-moduleskromatv)), which reserves it an id
prefix and may pin its signing key. The worker serves every listed registry
again as one, the community registry at `/community` (`registry.json`,
`index.json` and `m/{id}.json` beneath it), read live from each author's host
the way a server reads it, kept for an hour, and falling back on a copy up to a
week old when that host fails. It serves a module only under its registry's
prefix, never an id the official registry serves, only https artifacts, and,
when the entry pins a key, only versions that key signed. Being listed grants
nothing a server does not check again: every check above still applies.

## Which registry serves an id

An id is resolved against the operator's **configured registry list**, in
precedence order, with official pinned first. There is no group-prefix routing:
a reverse-DNS prefix map (`com.acme` → some host) would let any module drag in a
registry the operator never approved, which is the opposite of what the list is
for. A build-time tool may map prefixes to registries for its own resolution;
the wire format does not depend on it.

## Permissions

An `index.json` row and a module record carry what each version may do and reach,
as its manifest declares it, so an install screen can show it before anything is
downloaded: the `permissions` block, `storage` (the core tables and the account
columns it reads or writes), `settings` (the core settings keys) and `helpers`
(the programs it pins). A row that runs programs always carries `helpers`, `{}`
when every one comes from the server. A row with no `permissions` block reads as
"does not say" for what the module may do on the network and with programs,
and the screen still shows the storage and the settings the row declares. A
row from a catalog that predates the other three still parses, and the screen
shows less. A bundle whose `permissions`, core tables, `settings` or `helpers`
differ from its row is refused at install, so a bundle from such a row may
declare none of the three it left out.

## Places

A row and a module record also carry `ui`, the places in the app each version
fills, by slot name, as its manifest declares them. The install screen names
those places before anything is downloaded, with the rows a module that answers
`home-row` adds to the home page. A row that leaves `ui` out, or carries one
this server cannot read, still installs, and the screen names fewer places.
