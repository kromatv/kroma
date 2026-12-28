# @kromatv/sdk

Build KROMA modules. One package: the SDK, the design system's types, the Rust
crates a module links, and the `kroma` CLI.

```bash
bunx @kromatv/sdk create                 # a few questions, then a project ready to run
cd tv.acme.notes
bun run kroma dev                    # build, install, rebuild on every save
bun run kroma icon                   # draw its icon, in the browser
bun run kroma test                   # its tests, the page's included
bun run kroma check                  # manifest, types, clippy
bun run kroma audit                  # start it alone and list what it attempts
bun run kroma upgrade                # move to the newest SDK and say what changed
bun run kroma build                  # dist/modules/tv.acme.notes.kmod (+ .sha256)
bun run kroma install --server http://kroma.local:4040
bun run kroma publish                # release on GitHub, and make the repository a registry
```

Bun 1.4 or newer, and a Rust toolchain with the `wasm32-wasip2` target for a
module with a server crate (the scaffold pins both in `rust-toolchain.toml`). The project depends on `@kromatv/sdk`
and nothing else of KROMA's: the SDK and the kit as declarations (a page's
runtime is the KROMA app's, injected when the module loads), and the Rust SDK
crates under `node_modules/@kromatv/sdk/rust`, which the scaffolded `Cargo.toml`
path-depends on.

## What a module is

```
tv.acme.notes/
  module.json          the manifest: id, version, engines, points, storage
  icon.svg
  locales/{en,fr}.json every user-visible string is a key
  ui/src/module.tsx    export default defineModule({ pages: [...] })
  ui/src/api.gen.ts    the page's client for the server's routes, written by kroma
  server/              a cargo workspace: the component the server runs
  migrations/          the module's own database schema, when it keeps one
  points/              the contracts of the points it defines or speaks
  package.json         depends on @kromatv/sdk
  tsconfig.json        extends @kromatv/sdk/tsconfig
```

`kroma build` compiles the server crate to a WebAssembly component
(`wasm32-wasip2`, the `release-kmod` profile), builds the frontend into `fe/` (a
bundle that takes React, the design system and the SDK from the host at load
time, so a page renders inside the host's theme with one React on the page, and
`native.js`, the same frontend as one script for a host that runs it natively), and
packs `module.json` + `module.wasm` + the icon + `fe/` + `locales/` into a zstd tar. The same
`<id>.kmod` installs on every platform a server runs on.

`kroma dev` uploads a debug build to the server and re-uploads whatever half
changed on every save: the server replaces the running module and keeps its
database. The server can be this machine or another one on the network, after
`kroma login <server>` once with an account that has `settings.manage`: it
prints a code to approve in the browser. The build is cargo's `dev` profile at
`opt-level = 1` without debug info, and the server compiles a `kroma dev` upload
with Winch rather than optimising it, so a Rust change is running about two
seconds after the save. The frontend is also served live from this machine, so a
save under `ui/src` reaches your open page without an install.

The icon studio runs beside it: a page on this machine that draws `icon.svg`,
and each change installs. `kroma icon` opens it alone, or draws from its options
([`docs/modules/icon.md`](../../docs/modules/icon.md)).

With no server listening on `http://localhost:4040`, `kroma dev` runs a
throwaway one from the published Docker image (`ghcr.io/kromatv/kroma:stable`,
the latest stable server, on `127.0.0.1` only; a canary of the CLI runs
`:latest`), creates its owner, signs in, and prints the password to open it
with, the same one every time, and the address of each page of the module. Of
that server's log it shows what is about the module, or all of it with
`--server-logs`. Ctrl+C stops it and deletes its data; the demo videos stay in
`~/.cache/kroma/demo-media` for the next one. `--server-bin <path>` runs a
`kroma-server` binary instead, and `--server-image` another image.

## Commands

| Command | What it does |
|---|---|
| `create [dir]` | Scaffold a module, with tests and a git history; under `modules/` in a repository that holds several. `--yes` takes every default; `--kind full\|server\|ui`, `--storage` for one that keeps notes in a database, `--example tonight` for a complete one, or a smaller one: `bedtime`, `diary`, `dim`, `next`, `week`. |
| `init [dir]` | Start a repository that holds several modules, on one version of the SDK and one toolchain. |
| `dev` | Build once, install, then rebuild and reinstall on every save; the frontend reloads live in the page. `--server`, `--token`; with no server running, starts a throwaway one: `--server-bin`, `--server-image`, `--server-logs`. |
| `build [dirs]` | Pack `.kmod` bundles into `dist/modules`. `--out`, `--debug`. |
| `check [dirs]` | Manifest valid, migrations locked, generated client current, frontend typed and its imports in bounds, clippy clean here and for `wasm32-wasip2`. `--fix` locks new migrations; `--no-rust`, `--no-ts`. |
| `test [dirs] [names]` | Run the module's cargo tests and its page's, or the ones whose name holds a word. `--no-rust` runs the page's alone; `--component` the cargo ones as the component a server runs. |
| `audit [dirs]` | Start the module alone, let nothing out, and print what it attempted beside what it declares. `--json`. |
| `upgrade` | Install the newest SDK, print what changed for a module since the one it had, refresh its pinned contracts and check it. `--to <version\|canary>`, `--notes <file>`. |
| `i18n` | The module's translations: how far each language has come, `new`, `todo`, `fill`, `check`. |
| `install [id]` | Upload a packed bundle to a server. `--file`, `--from`, `--server`, `--token`. |
| `login [server]` | Sign in once with a code approved in a browser; the token is kept in `~/.config/kroma/cli.json`. `--email` and `--password` sign in with a password instead; `--no-browser`. |
| `cargo <sub>` | One cargo subcommand in every module workspace. |
| `registry` / `serve` | A directory of bundles as a static or live RFC 110 registry. `registry --sign` signs each bundle with your key. |
| `point add\|sync` | Pin a copy of a definer's point contract in `points/` and print the manifest entries; refresh every pin, `--major` for a breaking one. `add --from <path\|url>`. |
| `stamp [dirs]` | Build every module at the version its release takes: the published one, or the next where its bundle moved. Starts from what the repository publishes, or `--published`. `--out`. |
| `release` | Which packed modules publish on their own tags, against the live catalog. |
| `publish [dirs]` | Build, sign with your key (`~/.config/kroma/signing-key.pem`, or `KROMA_SIGNING_KEY`), release `<id>@<version>` on GitHub, keep the registry on the `kroma-registry` branch and print the address to add. `--repo`, `--branch`, `--from`, `--dry-run`. |

With no directory given, `build`, `check` and `cargo` run over the
module in the current directory, or over every `modules/*` below it: the same
CLI drives one module and the KROMA repository's nineteen.

## What a frontend may import

`@kromatv/sdk` (the SDK, also reachable as `@kromatv/module-sdk`), `@kromatv/ui/kit` and
`@kromatv/ui/tokens`, `@kromatv/core`, `@kromatv/client` and every
`@kromatv/client/<domain>`, `@kromatv/i18n`, `react`, `react-dom`,
`react-native`, `@tanstack/react-query`, `@tanstack/react-router`,
`react-call`. The host provides all of them and the bundle never carries
them; a deep kit import (`@kromatv/ui/kit/atoms/button`) is folded onto
`@kromatv/ui/kit`, and any other `@kromatv/*` import fails the build. Anything
else (`zod`, an icon set, your own code) is bundled.

Start with [Write your first module](https://github.com/kromatv/kroma/blob/main/docs/modules/first-module.md).
Every guide and the reference are listed in
[`modules/README.md`](https://github.com/kromatv/kroma/blob/main/modules/README.md).
