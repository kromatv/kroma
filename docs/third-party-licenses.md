# Third-party licenses

Every build lists the third-party code it ships, with each license text, and
the web client shows that list on its About page (`/about`, under More in the
sidebar and in the command menu), searchable and narrowed to the Rust crates,
the npm packages or the vendored fonts and media. Nothing here is written by
hand: the lists come out of the build, so a dependency added or removed shows
up, or goes away, on the next one.

## Where each list comes from

| Build | Collected by | Written to | Read from |
| --- | --- | --- | --- |
| Server | `server/build.rs`, with the `kroma-notices` crate | `OUT_DIR/third-party-licenses.json`, compiled into the binary | `GET /api/licenses` (signed in) |
| Web client, desktop | the `thirdPartyNotices` Vite plugin in `@kromatv/bundler` | `third-party-licenses.json` and `THIRD-PARTY-NOTICES.txt` beside the bundle's entry | `/third-party-licenses.json` on the same origin |
| Icon studio | the same plugin | the same two files, in the SDK's `studio/` | the files themselves |

Both files have one shape, the zod schema in `@kromatv/client/licenses`: every
distinct text once, and every package pointing at the texts it ships.
`shippedPackages` in `@kromatv/core` merges the server's list with the app's,
so a package both ship is listed once, under both.

## The server's crates

`kroma_notices::emit` runs `cargo metadata --locked --offline` for the target
being built and keeps the crates the server links: normal dependencies reached
from `kroma-server`, never a build or dev dependency, never a crate of this
workspace. Each crate's text is, in this order:

1. its own `LICENSE*`, `LICENCE*`, `COPYING*` and `NOTICE*` files, and its
   `license-file`;
2. the files of another crate from the same repository under the same license
   (the members of a workspace published one by one often ship them only once);
3. the SPDX text of each license its `license` expression names, from
   `server/crates/kroma-notices/spdx/`, under the crate's own authors.

A crate none of these covers is a warning on a laptop and fails the build under
CI. The fix is almost always the third case: add the SPDX text of the license
it names to `spdx/` and to `TEXTS` in `spdx.rs`.

A crate of this workspace that holds something others made, such as a table
copied out of a reference implementation, names it in a `third-party.json`
beside its `Cargo.toml`: the work, its version, license and source, and the file
of the crate its license text is in. `server/crates/kv1-sound/third-party.json`
lists the tables of Opus. A list that cannot be read, or a text that is missing,
fails the build under CI like a crate with no license.

`cargo metadata` reads the dev-dependencies of every member of the workspace,
which `cargo build` never downloads. A build in a fresh cargo home, as in a
container, runs `cargo fetch --locked` first, or the list comes out empty:
`clients/synology/build.sh` and `server/Dockerfile` both do. The release build
passes `CI` into its container, so an empty list fails it instead of
shipping.

## The app's packages

The plugin lists the installed packages whose modules end up in the bundle,
not everything in `package.json`, with the license files each one carries. A
file the build makes from a package counts too, when it names the one it came
from (`originalFileName`), as the icon studio's `tabler.json` does.
It runs for the `client` environment only, so a server render never writes one.

A file this repository vendors (a font, a sound) is listed when the bundle
emits it and a `third-party.json` sits beside it, naming the work, its version,
license, source, the files of it the folder holds and its notice file. See
`packages/ui/src/assets/fonts/third-party.json`. Data compiled into a module
works the same way: the bundle carries `region-names.gen.ts`, so the
`third-party.json` beside it in `packages/core/src/region-names/` lists Unicode
CLDR. A vendored file with no `third-party.json` is not listed: add one in the
same change that adds the file.
