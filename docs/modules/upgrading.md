# Move a module to a new SDK

A module is built against one version of `@kromatv/sdk`: its types, its Rust
crates and the `kroma` CLI all come from that one package. A new SDK never
reaches your module by itself. You move to it with one command, when you want
what it brings.

## Upgrade

In the folder whose `package.json` depends on `@kromatv/sdk`, run:

```bash
bun run kroma upgrade
```

It does four things:

1. Installs the newest released SDK, and writes it to `package.json` and
   `bun.lock`. An exact version stays exact, and a range stays a range.
2. Prints what each release since yours changed for a module. What breaks comes
   first, with [what to write instead](breaking-changes.md), and the rest has a
   link to each pull request.
3. Copies the contracts in `points/` again from the new SDK, as
   `kroma point sync` does.
4. Runs `kroma check` with the new SDK, which also moves the Rust crates in
   `server/Cargo.lock`.

It exits with an error when the check fails, and the new SDK stays installed so
that you can fix what the check names. In a repository with several modules
under `modules/`, the command runs over all of them.

`kroma upgrade` came with the SDK 0.1.41. From an older one, run
`bun add @kromatv/sdk@latest` once instead.

Then run the tests, and commit `package.json` with both lock files:

```bash
bun run kroma test
```

## Choose the version

`--to` takes a version, and goes back as well as forward:

```bash
bun run kroma upgrade --to 0.1.41
```

Every release since the first, 0.1.39, stays on npm: none is ever removed, so a
module that is not ready for a new SDK keeps building with the one it names.

`--to canary` takes the SDK built from the last change on KROMA's `main` branch.
Use it to try something that is not released yet, on a server that is a canary
too, and move to the release when it comes out.

## Upgrade from CI

`--notes` writes what changed to a file as well, for a workflow that opens a
pull request:

```bash
bun run kroma upgrade --notes upgrade.md
```

The file is left alone when the SDK is already the newest one.

## Does the module need a newer server?

Not because of the upgrade. `engines.server` in `module.json` stays as you wrote
it, so the module still installs on the servers it did. Raise it only when the
module starts to use something an older server does not have. See
[the reference](reference.md#engines).

## Related

- [What a new SDK breaks](breaking-changes.md)
- [Test a module](testing.md)
- [Publish a module](publishing.md)
- The changelog itself is `node_modules/@kromatv/sdk/CHANGELOG.md`.
