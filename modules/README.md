# Modules

KROMA's core is playback and the catalog. Everything else (downloads,
indexers, acquisition, VPN, transcription, embeddings, discovery, remote
access, trailers, imports) is a module: a WebAssembly component with a
reverse-DNS id, such as `tv.kroma.torrents`, that the server installs, runs and
forwards requests to.

No module is compiled into the server. A module reaches a server as a `.kmod`
bundle, installed from **Admin** > **Modules**, from a registry or by upload.
It is written the same way inside this repository, as one folder here, and
outside it, with `bunx @kromatv/sdk create` and the public `@kromatv/sdk`
package. This folder holds the 21 first-party modules, and `lib/` the Rust
libraries several of them link.

A module reaches the network, the files and the core only through what its
`module.json` declares. [Module security](../docs/module-security.md) covers
the permissions and how the server enforces them,
[networking](../docs/networking.md) how a module's connections are decided and
recorded, and [network modules](../docs/network-modules.md) how to provide a
network, such as a VPN, or sit in the decision path as middleware.

## Write one in five minutes

You need Bun 1.4 or newer, Rust installed with [rustup](https://rustup.rs),
and Docker. Create a module and start the dev loop:

```bash
bunx @kromatv/sdk create tv.acme.notes
cd tv.acme.notes
bun run kroma dev
```

Replace `tv.acme.notes` with an id of your own. With no server on
`http://localhost:4040`, `kroma dev` starts a throwaway one from the published
Docker image, and prints its address and the password of its owner, `dev`. It
installs the module, and installs it again on every save. Its page is under
**Admin** > **System**. To use a server you keep instead, sign in to it once
with `bun run kroma login` and its address.

[Write your first module](../docs/modules/first-module.md) walks through it
step by step: the page, the component, the generated client, the tests, and
the bundle. To start from a complete module instead, with settings, a daily
task, notifications and a row on the home page, add `--example tonight`. Five
smaller ones do one thing each and are in
[`packages/cli/examples`](../packages/cli/examples).

Inside this repository, every command is `bun run kroma`, run from the root.
`bun run kroma create tv.kroma.notes` puts the module under `modules/`, and
`bun run kroma dev modules/tv.kroma.notes` starts the loop, on a throwaway
server built from source when none is running.

## Guides

- [Iterate on a server](../docs/modules/dev-loop.md): `kroma dev`, the
  throwaway server, `kroma login`, and the page served live.
- [Draw the module's icon](../docs/modules/icon.md): the icon studio, `kroma
  icon`, and what an icon may hold.
- [Add routes and call them from the page](../docs/modules/routes.md): route
  attributes, permissions, errors, state, and the generated client.
- [Build the page](../docs/modules/frontend.md): the navigation, what a page
  may import, and a light entry.
- [Add an action to a title](../docs/modules/actions.md): a menu entry on a
  movie, a show or an episode, run by one of the module's routes.
- [Add a row to the home page](../docs/modules/home-rows.md): rows of titles
  on every viewer's home, answered through the core's `home-row` point.
- [Store data](../docs/modules/storage.md): the module's own database, its
  migration files, and a slice of the core database.
- [Define, answer and call a point](../docs/modules/points.md): contracts,
  providers and peers.
- [Add settings to a module](../docs/modules/settings.md): the admin's form,
  and the core settings a module reaches.
- [Run jobs and react to events](../docs/modules/jobs-and-events.md)
- [Notify people](../docs/modules/notifications.md)
- [Reach a device in a television's home](../docs/modules/television-network.md):
  an HTTPS request a signed-in television makes on its own network.
- [Translate a module](../docs/modules/strings.md)
- [Test a module](../docs/modules/testing.md): `TestApp`, `FakeUpstream`,
  conformance, and the page's tests.
- [Audit a module](../docs/modules/audit.md): what it attempts beside what it
  declares.
- [Publish a module](../docs/modules/publishing.md): bundles, `kroma publish`,
  the list on modules.kroma.tv, and the release of this repository's modules.
- [Move a module to a new SDK](../docs/modules/upgrading.md): `kroma upgrade`,
  and what changed since the version it had.
- [What a new SDK breaks](../docs/modules/breaking-changes.md): what is gone in
  each release, and what to write instead.

## Reference

- [Module reference](../docs/modules/reference.md): the crate, the CLI, the
  manifest, the build, and where the generated references are.
- [How a module runs](../docs/modules/runtime.md): the environment, the hooks,
  instances, limits and raw sockets.
- [The importer point](../docs/modules/importer-point.md): what the core sends
  an importer, and what it reads back.

The design behind modules is in [the plugin model](../docs/module-plugin-model.md),
[module security](../docs/module-security.md),
[modules as .kmod](../docs/modules-as-kmod.md),
[module registries](../docs/module-registries.md) and
[publishing the SDK](../docs/module-sdk-publishing.md).

## Calling another module

A module never names a peer. It asks the host which modules answer a point,
and calls the methods that the point's contract describes, through the code
`kroma::contract!` generates from it. See
[Define, answer and call a point](../docs/modules/points.md).

## Storage

A module has no database unless `module.json` declares `storage`. With it, the
module gets its own database, whose schema is a folder of numbered SQL files,
and the slice of the core database its grant names. See
[Store data](../docs/modules/storage.md).

## Answering the `importer` point

An importer reads another media server and describes its household; the core
does every write. What the core sends for each of the eight methods, and what
it reads back, is in [The importer point](../docs/modules/importer-point.md).
