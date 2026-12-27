# Version numbers

KROMA has one version, `X.Y.Z`, for the server, the web app and the app of every
platform. Someone who reads 1.0.0 on their television and 1.0.0 on their phone
has the same release on both.

## Which number moves

| | Example | When | What it may change in the stored data |
| --- | --- | --- | --- |
| **Hotfix** | 1.0.0 to 1.0.1 | A bug in the latest release that cannot wait. Fixes alone. | Nothing. Going back to the release before is always safe. |
| **Release** | 1.0.0 to 1.1.0 | The usual release: features, fixes and speed. | It may add. The release before still reads the data. |
| **Major** | 1.9.0 to 2.0.0 | Something people have to act on, or a step the project wants to mark. | It may drop or rewrite. The notes say what, and going back takes a backup. |

The numbers count, they are not decimals: 1.10.0 comes after 1.9.0.

The database says which of the three a change of its data is. A hotfix adds no
step. A release adds steps that leave `READABLE_FROM` where it is, the oldest
version whose build still reads the latest database. A step that moves it belongs
to a major. A test works it out from the steps, so it cannot move unseen: see
[Database migrations](database-migrations.md).

Nobody types the number of a hotfix or of a release. `bun run ci version` works
it out from the titles of the pull requests since the last one:

- on `main`, a `feat`, `fix` or `perf` makes the next minor;
- on a release branch, a `fix` or `perf` makes the next patch, and a `feat`, a
  breaking change or a migration stops the build
  ([Hotfixes](ci.md#hotfixes)).

A hotfix alone raises the last number. `main` therefore never builds a number
that a hotfix may need, and both can be on their way at once.

A major is chosen, never worked out: a title with `!` does not make one, because
a store never lets a number come down again. The pull request that makes people
act writes the version in `server/Cargo.toml` and runs
`cargo update -p kroma-server` in `server/`. `main` builds that version until it
is released, then counts on from it.

## The build number

Every build also carries a number that only goes up: the minutes since 2020. A
store tells two builds of one version apart by it, and a canary is the version it
leads to with that number behind it, `1.1.0-canary.3674469`.

| Where | Version | Build |
| --- | --- | --- |
| App Store, TestFlight | `1.0.0` | `3674469` |
| Google Play | `1.0.0` | `36744690` on phones, `36744691` on televisions |
| Samsung, LG | `1.0.0` | none |
| Synology | `1.0.0.3674469` | in the version |
| Docker, npm, macOS, Windows, Linux | `1.0.0` | none |

## What the stores accept

These limits are why the version is a plain `X.Y.Z` and not a date:

- **Samsung and Windows** read three numbers, at most 255, 255 and 65535. A year
  such as 2027 does not fit.
- **Apple** takes a version only above the last one it approved, for ever. A
  number that jumps ahead never comes down again.
- **LG** wants three numbers with no leading zero, 1.0.0 or more, and higher at
  each submission. It received a 1.1.35 before the first release, so its store
  has KROMA under an id of its own, where the count starts at 1.0.0
  ([Build the package](../clients/webos/STORE.md#2-build-the-package)).
- **Google Play** compares the build number alone.

## The versions beside it

- `@kromatv/sdk` and `@kromatv/ui` are libraries, so their number speaks to the
  code that calls them. Each has its own, in the `package.json` of
  `packages/module-sdk` and `packages/ui`: a change that breaks something raises
  the middle digit there, and a build takes the next free last digit by itself
  ([Publishing the SDK](module-sdk-publishing.md)).
- `@kromatv/installer` is a tool people run, and carries the release's version.
  A release publishes only those of the three that changed since the last one.
- A module has a version of its own. The official ones are released from
  [kromatv/modules](https://github.com/kromatv/modules)
  ([Publish a module](modules/publishing.md)).
- The relay is named by its commit ([The relay](relay.md)).
