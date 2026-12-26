# Publish a module

A module reaches a server as a `.kmod` bundle: uploaded by hand, or installed
from a registry the operator added. This guide installs a bundle on a server,
publishes a module from its GitHub repository, lists it on modules.kroma.tv,
serves bundles from another host, and releases a module of the KROMA
repository.

## Before you begin

- A module that passes `bunx kroma check`.
- A `version` in `module.json` that no earlier release of the module used. The
  Store offers an update by comparing versions, so a bundle that changed while
  its version stood still reaches nobody.
- An `engines.server` floor in `module.json`, such as `">=0.1.39"`. It names a
  released server, or the one your SDK comes from, never a later one. The
  server checks it when it installs the module and each time it starts it. See
  [the reference](reference.md#engines).

## Say who made it

The module's page in the Store shows who made it, under which licence, and
links to its source code. Write it in `module.json`:

```json
{
  "author": "Acme",
  "license": "MIT",
  "repository": "https://github.com/acme/kroma-notes",
  "homepage": "https://acme.example/notes",
  "category": "library"
}
```

- `license` is an [SPDX identifier](https://spdx.org/licenses/).
- `repository` is the https address of the source code. Name the module's own
  folder when the repository holds several. Without it, `kroma publish` gives
  the registry the GitHub repository it publishes to.
- `homepage` is the https address of a page about the module, if it has one.
- `category` is the shelf of the Store the module goes on: `playback`,
  `library`, `downloads`, `devices`, `network` or `migration`. A module that
  names none goes on the last shelf.

Every field is optional. A server reads an address that is not https, or a text
of more than 200 characters, as not said.

## Build and install a bundle

Build the bundle:

```bash
bunx kroma build
```

It compiles the component for `wasm32-wasip2` with the `release-kmod` profile,
builds the page into `fe/`, and packs `module.json`, `module.wasm`, the icon,
`fe/` and `locales/` into `dist/modules/tv.acme.notes.kmod`, with its
`.sha256`. The same file installs on every platform a server runs on.

Install it on the server you signed in to with `kroma login`:

```bash
bunx kroma install
```

`--server` names another server, and `--token` or `KROMA_TOKEN` gives a token
of an account with `settings.manage` without signing in. `--file` uploads
another `.kmod`. Or upload the `.kmod` in **Admin** > **Modules**.

The server applies the same checks as the Store: it refuses a bundle built for
another manifest schema, or one that carries a native binary, and says what to
do about it.

## Optional: try a registry locally

Serve the bundles in `dist/modules` as a registry:

```bash
bunx kroma serve
```

It serves the registry documents from the folder on port `4173`, read again on
every request. The bundle addresses follow the address each request came to,
so the same folder works on `localhost`, on a LAN address and behind a tunnel.
`--from` and `--port` serve another folder or port.

Add `http://localhost:4173` under **Admin** > **Modules** > **Registries** to
browse it. A server installs nothing from it, because it refuses a bundle
address that is not https: use `kroma install` to try a local build.

## Publish from GitHub

`kroma publish` releases a module from its own GitHub repository and serves
its registry from GitHub Pages. You need a GitHub repository that holds the
module, and a token: `GH_TOKEN`, else `GITHUB_TOKEN`, else the one
`gh auth login` signed in.

1. Print every step without writing anything:

   ```bash
   bunx kroma publish --dry-run
   ```

2. Publish:

   ```bash
   bunx kroma publish
   ```

   It builds the `.kmod`, creates the release `<id>@<version>` on the
   repository `origin` points at, and uploads the bundle and its `.sha256` to
   it. It then commits the registry documents to the `gh-pages` branch,
   keeping every version published before, and turns GitHub Pages on for that
   branch if it is off.

3. Give operators the URL it prints last:

   ```
   registry: https://acme.github.io/kroma-notes/registry.json
     add it under Admin > Modules > Registries
   ```

`--repo owner/name` publishes to another repository, and `--branch` serves the
registry from another branch. `--from dist/modules` publishes bundles already
packed, for a workflow that builds in a step of its own.

A version already released with other content is refused: write a new
`version` in `module.json`. Running it again with the same bundle uploads
nothing and refreshes the registry.

### Keep your signing key

Every bundle `kroma publish` releases is signed. The first run on a computer
creates an Ed25519 key at `~/.config/kroma/signing-key.pem`, readable by you
alone, and every later run signs with it. The registry carries each bundle's
signature beside its checksum.

A server that installs a signed module keeps the key, and from then on takes a
version of that module only when the same key signed it. Someone who takes over
your registry or your repository cannot ship an update to the servers that run
it. With a new key, every server that installed the module refuses your updates
until its operator removes the module and installs it again, and
`kroma publish` refuses to publish a version signed by another key than the one
before.

To publish from CI, store the content of the key file in the
`KROMA_SIGNING_KEY` secret. On CI, `kroma publish` creates no key: it stops
when it has none.

## List it on modules.kroma.tv

modules.kroma.tv gathers community registries into one. Every registry in
[`apps/modules/community.json`](../../apps/modules/community.json) is served
again at `https://modules.kroma.tv/community`, and shown in the Community
section under the official modules. A server reaches all of them with one
switch, the **Community** row under **Admin** > **Modules** > **Registries**,
or by adding that URL.

A registry joins by pull request. Add one entry to `community.json`:

```json
{
  "id": "acme-notes",
  "name": "Acme Notes",
  "author": "Acme",
  "repo": "acme/kroma-notes",
  "url": "https://acme.github.io/kroma-notes/registry.json",
  "prefix": "io.acme",
  "publicKey": "ed25519-…"
}
```

- `id` is a lowercase slug.
- `repo` is the GitHub repository with the module's source.
- `url` is the https URL `kroma publish` printed.
- `prefix` is the id space only this registry may serve: `io.acme` covers
  `io.acme` and every id that starts with `io.acme.`. It has at least two
  labels, is never `tv.kroma` or under it, and no two entries reserve the same
  or nested prefixes. A module outside it is not served, so no registry can
  take another author's ids.
- `publicKey` is optional: the key `kroma publish` printed. With it, the
  community registry serves only the versions that key signed.

The review reads the source, the manifest's permissions and what the module
does with them. Once listed, the community registry reads your registry live
and keeps a copy for an hour, so a new version shows up within the hour. When
your host does not answer, it serves a copy up to a week old. It drops an id
the official registry serves, an artifact that is not https, and an icon that
is not a small inline image. A server installs from it under the same checks
as from any other registry.

## Host a registry elsewhere

Any static host that serves https works too. Write the registry documents to a
folder:

```bash
bunx kroma registry --base https://modules.acme.example
```

Replace `https://modules.acme.example` with the https address the registry
will be served at. The command copies the bundles to `dist/registry`, and
writes beside them `catalog.json`, `registry.json`, `index.json`, `m/*.json`
and the schemas. `--sign` signs each bundle with the key `kroma publish` uses.
Upload that folder to the host, such as a bucket.

An operator then adds the address under **Admin** > **Modules** >
**Registries**. The server checks every bundle's sha256 before it unpacks it.
See [module registries](../module-registries.md) for the documents and how a
server chooses between registries.

## Release a module of the KROMA repository

Leave `version` in `module.json` alone: the release stamps it. A first-party
module releases on its own tag, `<module id>@<version>`, from
`.github/workflows/modules.yml`, which builds every module with `kroma stamp`:

1. Each module is built at its published version, or at a later one its
   `module.json` names.
2. A bundle whose bytes then differ from the published one takes the next
   version, from the squash titles of the commits that touched
   `modules/<id>` since its tag. Below 1.0, a breaking change (`!` or a
   `BREAKING CHANGE:` footer) bumps the minor and anything else the patch, so
   a `^0.4.0` range keeps holding. From 1.0 on, `feat` bumps the minor and a
   breaking change the major. A bundle that moved through a crate it links,
   with no commit of its own, takes a patch.
3. Only those modules are built again, and `module.json` in the tree is put
   back as it was. The version lives in the bundle, the tag and the catalog.

Write a version in `module.json` only to force one: a 1.0, or the floor that a
peer's `dependencies` range has to reach. `kroma check` compares those ranges
with the versions in the tree.

To see what CI decides, run the same two steps on your computer:

```bash
bun run kroma stamp
bun run kroma release --dry-run --repo kromatv/kroma
```

`kroma release` also writes `modules.json`, the mirror of the catalog. The
whole release train is in
[modules as .kmod](../modules-as-kmod.md#the-release-train).

## Next steps

- [Audit a module](audit.md)
- [Module reference](reference.md)
