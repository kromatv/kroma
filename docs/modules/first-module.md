# Write your first module

In this tutorial you create a KROMA module with a page in the admin and a Rust
component behind it. You install it on a KROMA server, change both halves
while it runs, and pack it into a bundle that installs on any KROMA server. It
takes about five minutes, plus the first build.

## Before you begin

- Bun 1.4 or newer.
- Rust, installed with [rustup](https://rustup.rs). The project pins its Rust
  version and the `wasm32-wasip2` target in `rust-toolchain.toml`, and rustup
  installs both the first time cargo runs.
- Docker. `kroma dev` runs a throwaway KROMA server in it for this tutorial.

If a KROMA server already runs on this computer at `http://localhost:4040`,
`kroma dev` uses it instead. Sign in to it once, before you start the module,
as [Iterate on a server](dev-loop.md#sign-in-to-a-server-you-keep) shows.

This guide is for `@kromatv/sdk` 0.1.40 or later. An earlier `create` writes no
tests, and fetches `/hello` by hand in the page.

## Create the module

1. In the folder that will hold the project, create it:

   ```bash
   bunx @kromatv/sdk create tv.acme.notes
   ```

   Replace `tv.acme.notes` with an id of your own: a reverse-DNS name, in
   lowercase.

2. Answer the questions. Keep the display name it offers, type one line about
   the module, choose **A page and a component**, and answer **No** to the
   database.

   The command writes the project to `tv.acme.notes/`, runs `bun install` and
   starts a git history. These are the files you work on:

   ```
   tv.acme.notes/
     module.json            the manifest: id, version, what the module needs
     server/src/lib.rs      the component: one route, GET /hello
     server/src/tests.rs    its tests
     ui/src/module.tsx      where the page sits in the admin
     ui/src/notes-page.tsx  the page
     ui/src/api.gen.ts      the page's client for the routes, written by kroma
     locales/en.json        the page's strings, and fr.json beside it
   ```

   Answer **Yes** to the database instead, and the module you get keeps notes:
   three routes over a table of its own, a page with a form and a list, and
   their tests.

## Start the module on a server

Go into the project and start the dev loop:

```bash
cd tv.acme.notes
bun run kroma dev
```

With no server running on this computer, `kroma dev` pulls the published
server image and starts a throwaway server from it. Once the server answers, it
prints the server's address, `http://127.0.0.1:4040`, and the password of its
owner account, `dev`.

The first run builds the component, which takes a few minutes. Then
`kroma dev` installs the module, prints `installed` and the address of the
module's page, and keeps watching the project. Leave it running.

## Open the page

1. In a browser on this computer, open the address `kroma dev` printed,
   `http://127.0.0.1:4040/admin/notes`.
2. Sign in as `dev` with the password it printed. The page is also in the
   menu, under **Admin** > **System** > **Notes**.

The page reads "Hello from Notes. The module answered: hello," followed by
your username. The first sentence comes from `locales/en.json`. The second is
what the component's `/hello` route answered.

## Change what the component answers

1. In `server/src/lib.rs`, change the text of the answer:

   ```rust
   #[kroma::get("/hello")]
   async fn hello(user: User) -> Hello {
       Hello {
           answer: format!("welcome back, {}", user.username),
       }
   }
   ```

2. Save the file. `kroma dev` rebuilds the component and installs it again.
   After the first build, this takes about two seconds.
3. Reload the page. It now ends with "welcome back," and your username.

## Change the page

The page calls the route through `ui/src/api.gen.ts`, a typed client with one
hook per route, named after its handler: the `hello` handler gives `useHello`.
`kroma dev` writes it again each time the component builds, so a field you add
to `Hello` in Rust is typed in the page.

1. In `ui/src/notes-page.tsx`, give the page a subtitle, under its title:

   ```tsx
   <PageHeader.Root>
     <PageHeader.Title>{t('page.title')}</PageHeader.Title>
     <PageHeader.Subtitle>{t('page.lead')}</PageHeader.Subtitle>
   </PageHeader.Root>
   ```

2. Write its text in `locales/en.json`, and in `locales/fr.json`:

   ```json
   "page.lead": "My first module",
   ```

3. Save. The page changes in place, without a reload and without an install.

`useHello` waits for the answer and returns it parsed. While it waits, the
admin shows its loading state, and if the call fails, its error panel with a
retry. The page draws neither.

The page changes in place because `kroma dev` serves `ui/` from your computer,
and the server loads your page from there once `kroma dev` has printed a line
that starts with `ui served live`. If it printed instead that the server does
not load the UI from `kroma dev`, each save under `ui/` rebuilds and installs
the module, and you reload the page to see the change.

## Run the tests

In another terminal, run the module's tests:

```bash
bun run kroma test
```

They fail: `hello_greets_the_person_who_is_signed_in` still expects "hello,
sam". In `server/src/tests.rs`, change it to what the component answers now:

```rust
assert_eq!(hello.answer, "welcome back, sam");
```

Run them again, and they pass, with the page's own, in
`ui/src/notes-page.test.tsx`. A test serves the module the way the server does,
with no server running, so they take a second or two.
[Test a module](testing.md) has the rest.

## Pack the bundle

1. Stop `kroma dev` with Ctrl+C. The throwaway server stops, and its data is
   deleted. On a server you keep, the module stays installed.
2. Check the project:

   ```bash
   bun run kroma check
   ```

   It validates `module.json`, typechecks the page and runs clippy on the
   component.

3. Build the bundle:

   ```bash
   bun run kroma build
   ```

   It writes `dist/modules/tv.acme.notes.kmod` and its `.sha256`.

The `.kmod` file is the whole module. It installs from **Admin** >
**Modules**, on a server of any platform.

## Next steps

- [Iterate on a server](dev-loop.md): what `kroma dev` does on every save, and
  how to point it at another server.
- [Draw the module's icon](icon.md): in the icon studio, while the module runs.
- [Add routes and call them from the page](routes.md): parameters, bodies,
  permissions and errors.
- A complete module to read or start from:
  `bunx @kromatv/sdk create tv.acme.evening --example tonight` writes one with a
  button on each film, a row on the home page, settings, a daily task, a
  notification and a webhook, in
  [`packages/cli/examples/tonight`](../../packages/cli/examples/tonight).
  [kroma.tv/developers](https://kroma.tv/developers) explains its code line by
  line.
- Five small modules, one idea in each, under
  [`packages/cli/examples`](../../packages/cli/examples): `dim` turns the lamps
  down when a film starts, `week` tells everyone each Friday what is new, `next`
  finds the date of the next episode, `diary` keeps a diary for each person, and
  `bedtime` is a page with no Rust.
- [All the module guides](../../modules/README.md).
