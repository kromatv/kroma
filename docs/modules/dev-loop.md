# Iterate on a server

`kroma dev` builds your module, installs it on a KROMA server, and installs it
again each time you save. This guide covers which server `kroma dev` installs
on, the throwaway server it starts when none is running, how to sign in to a
server you keep, and what each save does.

## Before you begin

- A module project, such as the one [Write your first module](first-module.md)
  creates.
- Docker, for the throwaway server outside the KROMA repository. Or a KROMA
  server on this computer or on your network, and an account on it with the
  `settings.manage` permission.
- Inside the KROMA repository, every `bun run kroma` in this guide is
  `bun run kroma`, run from the repository root with the module's folder:
  `bun run kroma dev modules/tv.acme.notes`.

## Start the loop

In the module's folder, start it:

```bash
bun run kroma dev
```

It installs on the first of these it finds: the server `--server` names, the
one `KROMA_SERVER` names, the one you last signed in to, and
`http://localhost:4040`. The token follows the same order: `--token`, then
`KROMA_TOKEN`, then the one `kroma login` kept for that server.

The server can be this computer or a NAS. The upload is the same for both.
`kroma install` uploads a bundle that `kroma build` packed in the same way.

## The throwaway server

When that address is `http://localhost`, `http://127.0.0.1` or `http://[::1]`
and nothing listens there, `kroma dev` starts a throwaway server on it: an
empty data folder holding the demo titles, and an owner account named `dev`
that the CLI creates and signs in with. Once the server answers, it prints the
address and the owner's password, and once the module is installed, the
address of each of its pages. Ctrl+C stops the server and deletes its folder.

The password is made once and kept in `~/.config/kroma/cli.json`, so every
throwaway server on this computer has the same one, and your browser can save
it.

Of the server's log, the terminal shows what your module writes, what the
server warns of that names your module, and every error. `--server-logs` shows
all of it.

The demo videos are kept. The first throwaway server writes them in up to half
a minute into `~/.cache/kroma/demo-media` (`$XDG_CACHE_HOME/kroma/demo-media`
when that is set), and a later one finds them there and answers in about a
second.

`kroma dev` runs the first of these servers that this computer has:

1. The `kroma-server` binary that `--server-bin <path>` or `KROMA_SERVER_BIN`
   names.
2. The Docker image that `--server-image <image>` names.
3. Inside the KROMA repository, the server built from source with
   `cargo build -p kroma-server`. The first build takes a few minutes. This
   server serves no web client until `bun run build:web` has run, and
   `kroma dev` prints the `bun run dev:web` command to use until then.
4. With Docker installed, `ghcr.io/kromatv/kroma:stable`, the latest stable
   server, published on the loopback address only. With a canary of the SDK,
   `ghcr.io/kromatv/kroma:latest`, the last build of the `main` branch: a
   module made with that SDK needs a server no older than it.

With none of them, it stops and lists them.

## Sign in to a server you keep

1. Sign in to the server:

   ```bash
   bun run kroma login http://kroma.local:4040
   ```

   Replace `http://kroma.local:4040` with the address of your server. The
   command prints a code and the page that approves it, and opens that page
   when it can. `--no-browser` only prints it.

2. On that page, approve the code while signed in as an account with the
   `settings.manage` permission. The CLI keeps the session token in
   `~/.config/kroma/cli.json`, and makes that server the default, so a later
   `bun run kroma dev` installs on it.

A script or CI signs in with a password instead: `--email` and `--password`,
or `KROMA_EMAIL` and `KROMA_PASSWORD`.

## What a save does

`kroma dev` watches `server/src`, `server/Cargo.toml`, `migrations`, `ui/src`,
`points`, `locales`, `module.json` and the icon, which the
[icon studio](icon.md#draw-it-while-the-module-runs) it runs beside the module
draws. Each save uploads the half
that changed, and the server replaces the running module and keeps its
database.

- A save in `server/` rebuilds the component and writes `ui/src/api.gen.ts`
  again, the page's client for its routes (see
  [Add routes and call them from the page](routes.md)). When that client
  changed, the page is built again in the same install.
- A save in `migrations/` does the same, once `bun run kroma check --fix` has
  locked the file: until then `kroma dev` says so and installs nothing, so a
  half-written step never reaches a database. See
  [Change the schema](storage.md#change-the-schema).
- A save in `locales/` or `module.json`, or in `ui/` when the page is not
  served live, rebuilds the page and writes `ui/src/messages.d.ts`, the types
  of the page's message keys.
- A build that fails prints `failed` and the error, and leaves the running
  module as it was.

The component is built with cargo's `dev` profile at `opt-level = 1`, without
debug info. `kroma dev` names this profile `dev-kmod` and passes it to cargo on
the command line, so no `Cargo.toml` declares it. The upload is marked as a dev
install, and the server compiles it with Winch, wasmtime's baseline compiler,
instead of optimising it with Cranelift. On a four-core computer, a one-line
Rust change is running about two seconds after the save: one second for cargo,
half a second for the compile. A save that touches only a catalog or the icon
keeps the compiled copy and takes under half a second.

The module runs slower than an installed one, which a dev loop does not
notice. Where Winch refuses a component, as it does for SIMD on an x86
processor without AVX, the server compiles it with Cranelift and says so in the
module's log. The next install that is not a dev install compiles the module
again, optimised.

## The page is served live

`kroma dev` also serves `ui/` with Vite on `127.0.0.1`, and tells the server to
load the module's page from there for your account only. When it prints a line
that starts with `ui served live`, reload the page once. From then on, a save
under `ui/src` changes the open page in about a third of a second, and nothing
is sent to the server. The module's pages mount again, so their local state
starts over.

A save in `locales/` or `module.json` still installs the module, so that the
server's copy keeps up, and the page gets it live too. When `kroma dev` stops,
the server forgets the live page. If you saved the page since the last
install, `kroma dev` installs it as it stands before it exits, except on a
throwaway server, which stops with it.

The browser has to run on the computer that runs `kroma dev`. A server that
does not load the live page makes `kroma dev` print that each save rebuilds
and installs it, and every save under `ui/` then does.

## Troubleshooting

### the server already ran a migration

A database runs each file of `migrations/` once. When you rewrite one that
`kroma dev` already installed, the module's database keeps what the earlier
text made. On a throwaway server, stop `kroma dev` and start it again for an
empty one. On a server you keep, uninstall the module, which deletes its data,
then save again.

### no token for http://kroma.local:4040

`kroma dev` has no token for the server it chose. Run `bun run kroma login` with
that address, or pass the address of the server you signed in to with
`--server`.

### no server answers, and there is none to start

Nothing listens on the loopback address `kroma dev` chose, and it found no way
to start a throwaway server. Install Docker, pass `--server-bin` with a
`kroma-server` binary, or pass `--server` with the address of a running
server.

### The server refuses the install

The server checks `engines.server` in `module.json` against its own version,
and refuses a module that needs a later one, with a message that says so.
`kroma create` writes the release of your SDK there. Update the server to that
release or a later one.

## Next steps

- [Add routes and call them from the page](routes.md)
- [Test a module](testing.md)
- [Publish a module](publishing.md)
